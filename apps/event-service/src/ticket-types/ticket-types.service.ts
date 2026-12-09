import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { assertEditable, canManage, Manager } from "../auth/manager";
import { eventCacheKey } from "../common/redis-keys";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";
import { CreateTicketTypeDto } from "./dto/create-ticket-type.dto";
import { UpdateTicketTypeDto } from "./dto/update-ticket-type.dto";

@Injectable()
export class TicketTypesService {
  private readonly logger = new Logger(TicketTypesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async create(eventId: string, actor: Manager, dto: CreateTicketTypeDto) {
    const event = await this.assertEventOwner(eventId, actor);
    if (event.ticketMode === "FREE_ENTRY") {
      throw new BadRequestException("Sự kiện vào cửa tự do không bán vé");
    }
    const showtimes = await this.prisma.showtime.findMany({ where: { eventId }, select: { id: true } });
    if (showtimes.length > 0 && !showtimes.some((s) => s.id === dto.showtimeId)) {
      throw new BadRequestException("Sự kiện có nhiều buổi — chọn buổi cho hạng vé này");
    }
    if (showtimes.length === 0 && dto.showtimeId) {
      throw new BadRequestException("Buổi không thuộc sự kiện này");
    }
    assertOrderBounds(dto.minPerOrder ?? 1, dto.maxPerOrder ?? null, dto.quantityTotal);
    assertSalesWindow(dto.salesEnd, event.endTime);
    const created = await this.prisma.ticketType.create({ data: { ...dto, eventId } });
    await this.bustEventCache(eventId);
    return created;
  }

  async update(id: string, actor: Manager, dto: UpdateTicketTypeDto) {
    const ticketType = await this.prisma.ticketType.findUnique({ where: { id } });
    if (!ticketType) {
      throw new NotFoundException("Ticket type not found");
    }
    const event = await this.assertEventOwner(ticketType.eventId, actor);
    if (event.status === "CANCELED") {
      throw new BadRequestException("Sự kiện đã hủy, không thể sửa hạng vé");
    }
    if (dto.quantityTotal !== undefined && dto.quantityTotal < ticketType.quantitySold) {
      throw new BadRequestException(`Không thể giảm số lượng xuống dưới ${ticketType.quantitySold} vé đã bán`);
    }
    assertOrderBounds(
      dto.minPerOrder ?? ticketType.minPerOrder,
      dto.maxPerOrder !== undefined ? dto.maxPerOrder : ticketType.maxPerOrder,
      dto.quantityTotal ?? ticketType.quantityTotal,
    );
    assertSalesWindow(dto.salesEnd ?? ticketType.salesEnd ?? undefined, event.endTime);
    const updated = await this.prisma.ticketType.update({ where: { id }, data: dto });
    // GET /events/:id embeds ticketTypes and is read-through cached — without
    // this, price/name/visibility edits stay invisible until the cache TTL.
    await this.bustEventCache(ticketType.eventId);
    return updated;
  }

  private async assertEventOwner(eventId: string, actor: Manager) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      throw new NotFoundException("Event not found");
    }
    if (!canManage(event.organizerId, actor)) {
      throw new ForbiddenException("You do not own this event");
    }
    assertEditable(event, actor);
    return event;
  }

  private async bustEventCache(eventId: string): Promise<void> {
    await this.redis.del(eventCacheKey(eventId)).catch((err) => {
      this.logger.warn(`Failed to bust event cache for ${eventId}: ${(err as Error).message}`);
    });
  }
}

function assertOrderBounds(min: number, max: number | null, total: number) {
  if (max !== null && max < min) {
    throw new BadRequestException(`Số vé tối đa mỗi giao dịch (${max}) không được nhỏ hơn số vé tối thiểu (${min})`);
  }
  if (total > 0 && min > total) {
    throw new BadRequestException(`Số vé tối thiểu mỗi giao dịch (${min}) không được lớn hơn tổng số vé (${total})`);
  }
}

/** A tier can't keep selling after its event is over. */
function assertSalesWindow(salesEnd: Date | undefined, eventEnd: Date) {
  if (salesEnd && salesEnd.getTime() > eventEnd.getTime()) {
    throw new BadRequestException("Thời gian đóng bán không được sau thời gian kết thúc sự kiện");
  }
}
