import { BadRequestException, NotFoundException } from "@nestjs/common";
import { PromotionsService } from "./promotions.service";

describe("PromotionsService", () => {
  let prisma: any;
  let service: PromotionsService;

  beforeEach(() => {
    prisma = {
      event: { findUnique: jest.fn(async () => ({ id: "e1", status: "PUBLISHED" })) },
      ticketType: { findFirst: jest.fn(async () => ({ id: "vip" })) },
      seatZone: { findFirst: jest.fn(async () => ({ id: "A" })) },
      promotion: {
        create: jest.fn(async ({ data }: any) => ({ id: "p1", ...data })),
        findMany: jest.fn(async () => []),
        findUnique: jest.fn(async () => null),
        update: jest.fn(async ({ data }: any) => ({ id: "p1", ...data })),
      },
    };
    service = new PromotionsService(prisma);
  });

  const base = { eventId: "e1", name: "Giáng sinh", discountType: "PERCENT" as any, value: 20 };

  it("creates a whole-event promotion", async () => {
    await expect(service.create("admin", base)).resolves.toMatchObject({ ticketTypeId: null, seatZoneId: null, value: 20, isActive: true, createdById: "admin" });
  });

  it("refuses a percentage above 100, a tier from another event, and a tier + zone together", async () => {
    await expect(service.create("admin", { ...base, value: 120 })).rejects.toBeInstanceOf(BadRequestException);
    prisma.ticketType.findFirst.mockResolvedValueOnce(null);
    await expect(service.create("admin", { ...base, ticketTypeId: "other" })).rejects.toThrow("Hạng vé không thuộc sự kiện này");
    await expect(service.create("admin", { ...base, ticketTypeId: "vip", seatZoneId: "A" })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.promotion.create).not.toHaveBeenCalled();
  });

  it("allows a fixed amount above 100đ and refuses a missing or canceled event", async () => {
    await expect(service.create("admin", { ...base, discountType: "FIXED", value: 50_000 })).resolves.toMatchObject({ value: 50_000 });
    prisma.event.findUnique.mockResolvedValueOnce(null);
    await expect(service.create("admin", base)).rejects.toBeInstanceOf(NotFoundException);
    prisma.event.findUnique.mockResolvedValueOnce({ id: "e1", status: "CANCELED" });
    await expect(service.create("admin", base)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuses an edit that moves the end before the start", async () => {
    prisma.promotion.findUnique.mockResolvedValue({ id: "p1", eventId: "e1", discountType: "PERCENT", value: 20, startsAt: new Date("2026-12-20"), endsAt: null });
    await expect(service.update("p1", { endsAt: new Date("2026-12-19") })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update("p1", { isActive: false })).resolves.toMatchObject({ isActive: false });
  });

  it("only counts promotions that are on, in their window, on a published and public event", async () => {
    const now = new Date("2026-12-15T10:00:00Z");
    await service.activeByEvent(["e1", "e1", "e2"], now);
    const where = prisma.promotion.findMany.mock.calls[0][0].where;
    expect(where.eventId).toEqual({ in: ["e1", "e2"] });
    expect(where.isActive).toBe(true);
    expect(where.event).toEqual({ status: "PUBLISHED", isPublic: true });
    expect(where.AND).toEqual([{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }]);
  });

  it("badges each event of a list and gives a ticket its best discount", async () => {
    prisma.promotion.findMany.mockResolvedValue([
      { id: "p1", eventId: "e1", name: "Toàn sự kiện", ticketTypeId: null, seatZoneId: null, discountType: "PERCENT", value: 10, endsAt: null },
      { id: "p2", eventId: "e1", name: "VIP", ticketTypeId: "vip", seatZoneId: null, discountType: "FIXED", value: 300_000, endsAt: null },
    ]);
    await expect(service.withBadges([{ id: "e1" }, { id: "e2" }])).resolves.toEqual([
      { id: "e1", promotion: { discountType: "PERCENT", value: 10 } },
      { id: "e2", promotion: null },
    ]);
    await expect(service.discountFor("e1", { ticketTypeId: "vip" }, 1_000_000)).resolves.toMatchObject({ discount: 300_000, rule: { name: "VIP" } });
    await expect(service.discountFor("e1", { ticketTypeId: "std" }, 500_000)).resolves.toMatchObject({ discount: 50_000, rule: { name: "Toàn sự kiện" } });
  });
});
