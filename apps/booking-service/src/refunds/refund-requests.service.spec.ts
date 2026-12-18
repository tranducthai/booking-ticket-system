import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { paidForItem, performanceStart, RefundRequestsService, requestDeadline } from "./refund-requests.service";

const DAY = 24 * 60 * 60 * 1000;

describe("refund helpers", () => {
  it("shares order discounts out over the items", () => {
    expect(paidForItem({ price: 500_000, quantity: 1 }, { subtotal: 1_000_000, totalAmount: 800_000 })).toBe(400_000);
    expect(paidForItem({ price: 500_000, quantity: 1 }, { subtotal: 500_000, totalAmount: 500_000 })).toBe(500_000);
    expect(paidForItem({ price: 0, quantity: 1 }, { subtotal: 0, totalAmount: 0 })).toBe(0);
  });

  it("counts the deadline from the ticket's showtime on a multi-date event", () => {
    const event = {
      startTime: "2027-01-01T13:00:00.000Z",
      ticketTypes: [{ id: "tt-late", showtimeId: "s2" }, { id: "tt-plain", showtimeId: null }],
      showtimes: [{ id: "s1", startTime: "2027-01-01T13:00:00.000Z" }, { id: "s2", startTime: "2027-01-10T13:00:00.000Z" }],
    };
    expect(performanceStart(event, "tt-late").toISOString()).toBe("2027-01-10T13:00:00.000Z");
    expect(performanceStart(event, "tt-plain").toISOString()).toBe("2027-01-01T13:00:00.000Z");
    expect(performanceStart(event, null).toISOString()).toBe("2027-01-01T13:00:00.000Z");
    expect(requestDeadline(new Date("2027-01-10T13:00:00.000Z")).toISOString()).toBe("2027-01-07T13:00:00.000Z");
  });
});

describe("RefundRequestsService", () => {
  let prisma: any;
  let ticketClient: any;
  let eventClient: any;
  let rabbit: any;
  let service: RefundRequestsService;
  const startsIn = (days: number) => new Date(Date.now() + days * DAY).toISOString();

  const item = {
    id: "item-1",
    orderId: "order-1",
    ticketTypeId: "tt-1",
    seatId: null,
    price: 1_500_000,
    quantity: 1,
    canceledAt: null,
    refundedAt: null,
    order: { id: "order-1", userId: "u1", status: "TICKET_ISSUED", subtotal: 1_500_000, totalAmount: 1_500_000 },
  };
  const dto = { reason: "Bận việc đột xuất", bankCode: "VCB", bankName: "Vietcombank", accountNumber: "0071 0012 34567", accountName: "nguyen van an" } as any;

  beforeEach(() => {
    prisma = {
      orderItem: { findUnique: jest.fn(async () => item), updateMany: jest.fn(async () => ({ count: 1 })), count: jest.fn(async () => 0) },
      order: { update: jest.fn(async () => ({})) },
      refundRequest: {
        create: jest.fn(async ({ data }: any) => ({ id: "0a1b2c3d-0000-0000-0000-000000000000", status: "PENDING", rejectReason: null, decidedAt: null, decidedBy: null, createdAt: new Date(), ...data })),
        findFirst: jest.fn(async () => null),
        findUnique: jest.fn(),
        updateMany: jest.fn(async () => ({ count: 1 })),
        update: jest.fn(async () => ({})),
      },
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
    };
    ticketClient = {
      get: jest.fn(async () => ({ id: "t1", userId: "u1", orderItemId: "item-1", eventId: "e1", status: "ISSUED" })),
      ownerCancel: jest.fn(async () => ({ ticketId: "t1", orderItemId: "item-1", eventId: "e1" })),
    };
    eventClient = {
      getEvent: jest.fn(async () => ({ id: "e1", title: "Show", startTime: startsIn(20), ticketTypes: [{ id: "tt-1", name: "Khu A", showtimeId: null }], showtimes: [] })),
      seatLabel: jest.fn(async () => null),
    };
    rabbit = { publish: jest.fn(async () => undefined) };
    const activity = { record: jest.fn(async () => undefined) };
    const users = { contacts: jest.fn(async () => new Map()) };
    service = new RefundRequestsService(prisma, activity as any, eventClient, ticketClient, users as any, rabbit);
  });

  it("takes a request for the full amount paid, and leaves the ticket alone", async () => {
    const r = await service.create("t1", "u1", dto);
    expect(prisma.refundRequest.create.mock.calls[0][0].data).toMatchObject({ amount: 1_500_000, ticketLabel: "Khu A", accountNumber: "0071001234567", accountName: "NGUYEN VAN AN" });
    expect(r).toMatchObject({ code: "HT-0A1B2C3D", accountLast4: "4567", status: "PENDING" });
    expect(r).not.toHaveProperty("accountNumber");
    expect(ticketClient.ownerCancel).not.toHaveBeenCalled();
  });

  it("refuses after the deadline (3 days before the show)", async () => {
    eventClient.getEvent.mockResolvedValue({ id: "e1", startTime: startsIn(2.5), ticketTypes: [], showtimes: [] });
    await expect(service.create("t1", "u1", dto)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("refuses someone else's ticket and a free one", async () => {
    await expect(service.create("t1", "u2", dto)).rejects.toBeInstanceOf(ForbiddenException);
    prisma.orderItem.findUnique.mockResolvedValue({ ...item, price: 0, order: { ...item.order, subtotal: 0, totalAmount: 0 } });
    await expect(service.create("t1", "u1", dto)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("approving cancels the ticket, marks the item refunded and tells the buyer", async () => {
    prisma.refundRequest.findUnique.mockResolvedValue({
      id: "r1", ticketId: "t1", userId: "u1", eventId: "e1", orderId: "order-1", orderItemId: "item-1", amount: 1_500_000,
      ticketLabel: "Khu A", performanceStartsAt: new Date(startsIn(20)), bankName: "Vietcombank", accountNumber: "0071001234567", status: "PENDING",
    });
    await service.approve("r1", "admin");
    expect(ticketClient.ownerCancel).toHaveBeenCalledWith("t1", "u1");
    expect(prisma.order.update).toHaveBeenCalledWith({ where: { id: "order-1" }, data: { refundedAmount: { increment: 1_500_000 } } });
    const keys = rabbit.publish.mock.calls.map((c: any[]) => c[1]);
    expect(keys).toEqual(["order-canceled", "refund-request-approved"]);
    expect(rabbit.publish.mock.calls[1][2]).toMatchObject({ code: "HT-R1", accountLast4: "4567", amount: 1_500_000 });
  });

  it("puts the request back to pending when the ticket can't be canceled (already checked in)", async () => {
    prisma.refundRequest.findUnique.mockResolvedValue({ id: "r1", ticketId: "t1", userId: "u1", status: "PENDING" });
    ticketClient.ownerCancel.mockRejectedValue(new ConflictException("Không thể hủy: vé đã được check-in"));
    await expect(service.approve("r1", "admin")).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.refundRequest.update).toHaveBeenCalledWith({ where: { id: "r1" }, data: { status: "PENDING", decidedBy: null, decidedAt: null } });
    expect(rabbit.publish).not.toHaveBeenCalled();
  });

  it("a request someone already decided can't be decided again", async () => {
    prisma.refundRequest.findUnique.mockResolvedValue({ id: "r1", status: "APPROVED" });
    prisma.refundRequest.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.approve("r1", "admin")).rejects.toBeInstanceOf(ConflictException);
    await expect(service.reject("r1", "admin", "Sai thông tin")).rejects.toBeInstanceOf(ConflictException);
    expect(ticketClient.ownerCancel).not.toHaveBeenCalled();
  });
});
