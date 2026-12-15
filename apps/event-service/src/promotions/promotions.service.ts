import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { EventStatus, Prisma, type Promotion } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { CreatePromotionDto, UpdatePromotionDto } from "./dto/promotion.dto";
import { badgeOf, bestDiscount, type PricedTarget, type PromotionRule } from "./promotion-pricing";

const toRule = (p: Promotion): PromotionRule => ({
  id: p.id,
  name: p.name,
  ticketTypeId: p.ticketTypeId,
  seatZoneId: p.seatZoneId,
  discountType: p.discountType,
  value: Number(p.value),
});

/** What a public event read carries about its promotions. */
export type PublicPromotion = PromotionRule & { endsAt: Date | null };

/**
 * Admin-set automatic discounts (prisma/schema.prisma `model Promotion`). Admins manage them
 * here; the hold path asks `discountFor` what to take off each ticket, and the public reads
 * attach `promotion` (the card badge) / `promotions` (the tiers' struck-through prices).
 */
@Injectable()
export class PromotionsService {
  constructor(private readonly prisma: PrismaService) {}

  // --- admin -----------------------------------------------------------------------------------

  async list(eventId?: string) {
    const rows = await this.prisma.promotion.findMany({
      where: eventId ? { eventId } : {},
      include: {
        event: { select: { id: true, title: true, status: true, isPublic: true, ticketMode: true } },
        ticketType: { select: { id: true, name: true, price: true } },
        seatZone: { select: { id: true, name: true, price: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return rows;
  }

  async create(adminId: string, dto: CreatePromotionDto) {
    const event = await this.prisma.event.findUnique({ where: { id: dto.eventId }, select: { id: true, status: true } });
    if (!event) throw new NotFoundException("Không tìm thấy sự kiện");
    if (event.status === EventStatus.CANCELED) throw new BadRequestException("Sự kiện đã hủy — không tạo khuyến mãi được");
    const target = await this.checkTarget(dto.eventId, dto.ticketTypeId ?? null, dto.seatZoneId ?? null);
    this.checkValue(dto.discountType, dto.value);
    return this.prisma.promotion.create({
      data: {
        eventId: dto.eventId,
        ...target,
        name: dto.name,
        discountType: dto.discountType,
        value: dto.value,
        startsAt: dto.startsAt ?? null,
        endsAt: dto.endsAt ?? null,
        isActive: dto.isActive ?? true,
        createdById: adminId,
      },
    });
  }

  async update(id: string, dto: UpdatePromotionDto) {
    const current = await this.prisma.promotion.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Không tìm thấy khuyến mãi");
    const data: Prisma.PromotionUncheckedUpdateInput = {};
    if (dto.ticketTypeId !== undefined || dto.seatZoneId !== undefined) {
      Object.assign(data, await this.checkTarget(current.eventId, dto.ticketTypeId ?? null, dto.seatZoneId ?? null));
    }
    const discountType = dto.discountType ?? current.discountType;
    const value = dto.value ?? Number(current.value);
    if (dto.discountType !== undefined || dto.value !== undefined) this.checkValue(discountType, value);
    const startsAt = dto.startsAt !== undefined ? dto.startsAt : current.startsAt;
    const endsAt = dto.endsAt !== undefined ? dto.endsAt : current.endsAt;
    if (startsAt && endsAt && endsAt <= startsAt) throw new BadRequestException("Thời gian kết thúc phải sau thời gian bắt đầu");
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.discountType !== undefined) data.discountType = dto.discountType;
    if (dto.value !== undefined) data.value = dto.value;
    if (dto.startsAt !== undefined) data.startsAt = dto.startsAt;
    if (dto.endsAt !== undefined) data.endsAt = dto.endsAt;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    return this.prisma.promotion.update({ where: { id }, data });
  }

  async remove(id: string) {
    const current = await this.prisma.promotion.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Không tìm thấy khuyến mãi");
    await this.prisma.promotion.delete({ where: { id } });
    return current;
  }

  /** Whole event (both null), one tier, or one zone — and it must belong to this event. */
  private async checkTarget(eventId: string, ticketTypeId: string | null, seatZoneId: string | null) {
    if (ticketTypeId && seatZoneId) throw new BadRequestException("Chọn một hạng vé hoặc một khu vực, không chọn cả hai");
    if (ticketTypeId) {
      const tier = await this.prisma.ticketType.findFirst({ where: { id: ticketTypeId, eventId }, select: { id: true } });
      if (!tier) throw new BadRequestException("Hạng vé không thuộc sự kiện này");
    }
    if (seatZoneId) {
      const zone = await this.prisma.seatZone.findFirst({ where: { id: seatZoneId, seatMap: { eventId } }, select: { id: true } });
      if (!zone) throw new BadRequestException("Khu vực không thuộc sự kiện này");
    }
    return { ticketTypeId, seatZoneId };
  }

  private checkValue(discountType: string, value: number) {
    if (discountType === "PERCENT" && (value < 1 || value > 100)) {
      throw new BadRequestException("Giảm theo % phải từ 1 đến 100");
    }
  }

  // --- what applies now --------------------------------------------------------------------------

  /**
   * Promotions in force right now, by event: active, inside their window, and only for events that
   * are PUBLISHED and public — a hidden or unapproved event never gets a discount.
   */
  async activeByEvent(eventIds: string[], now = new Date()): Promise<Map<string, PublicPromotion[]>> {
    const byEvent = new Map<string, PublicPromotion[]>();
    if (eventIds.length === 0) return byEvent;
    const rows = await this.prisma.promotion.findMany({
      where: {
        eventId: { in: [...new Set(eventIds)] },
        isActive: true,
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
        event: { status: EventStatus.PUBLISHED, isPublic: true },
      },
    });
    for (const row of rows) {
      const list = byEvent.get(row.eventId) ?? [];
      list.push({ ...toRule(row), endsAt: row.endsAt });
      byEvent.set(row.eventId, list);
    }
    return byEvent;
  }

  /** What to take off one ticket of `price` right now (0 when nothing applies) — used by the hold path. */
  async discountFor(eventId: string, target: PricedTarget, price: number) {
    const rules = (await this.activeByEvent([eventId])).get(eventId) ?? [];
    return bestDiscount(rules, target, price);
  }

  /** Adds `promotion` (the card badge, or null) to each event of a list. */
  async withBadges<T extends { id: string }>(events: T[]): Promise<Array<T & { promotion: ReturnType<typeof badgeOf> }>> {
    const byEvent = await this.activeByEvent(events.map((e) => e.id));
    return events.map((e) => ({ ...e, promotion: badgeOf(byEvent.get(e.id) ?? []) }));
  }

  /** Adds the badge and the full list (for each tier's struck-through price) to one event. */
  async withPromotions<T extends { id: string }>(event: T) {
    const rules = (await this.activeByEvent([event.id])).get(event.id) ?? [];
    return { ...event, promotion: badgeOf(rules), promotions: rules };
  }
}
