import { BadRequestException } from "@nestjs/common";
import { HoldsService } from "./holds.service";

/** POST /internal/seats/hold-batch: the seats must belong to the event the order is for. */
describe("HoldsService.holdSeatsBatch", () => {
  const seat = (id: string, eventId: string) => ({ id, status: "AVAILABLE", zoneId: "z1", zone: { price: 500_000, seatMap: { eventId } } });
  let prisma: any;
  let seatLock: any;
  let service: HoldsService;

  beforeEach(() => {
    prisma = { seat: { findMany: jest.fn(), updateMany: jest.fn(async () => ({ count: 1 })) } };
    seatLock = { tryAcquireAll: jest.fn(async () => true) };
    const redis = { scard: jest.fn(async () => 0), sadd: jest.fn(async () => 1) };
    const metrics = { seatHoldConflictsTotal: { inc: jest.fn() } };
    const config = { get: jest.fn(() => undefined) };
    const promotions = { activeByEvent: jest.fn(async () => new Map()) };
    service = new HoldsService(prisma, seatLock, { broadcastSeatUpdate: jest.fn() } as any, redis as any, metrics as any, config as any, promotions as any);
  });

  it("refuses a seat of another event before locking anything", async () => {
    prisma.seat.findMany.mockResolvedValue([seat("s1", "event-b")]);
    await expect(service.holdSeatsBatch(["s1"], "order-1", "u1", "event-a")).rejects.toBeInstanceOf(BadRequestException);
    expect(seatLock.tryAcquireAll).not.toHaveBeenCalled();
    expect(prisma.seat.updateMany).not.toHaveBeenCalled();
  });

  it("holds seats of the order's event", async () => {
    prisma.seat.findMany.mockResolvedValue([seat("s1", "event-a")]);
    await expect(service.holdSeatsBatch(["s1"], "order-1", "u1", "event-a")).resolves.toMatchObject([{ seatId: "s1", price: 500_000 }]);
  });
});
