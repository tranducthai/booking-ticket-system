import { CartService } from "./cart.service";

/** The money side of POST /cart/hold: admin promotions first, then a membership discount on what's left. */
describe("CartService.holdCart pricing", () => {
  let prisma: any;
  let eventClient: any;
  let service: CartService;

  beforeEach(() => {
    prisma = { order: { create: jest.fn(async ({ data }: any) => ({ ...data, items: data.items.create })), findMany: jest.fn(async () => []) } };
    eventClient = {
      getEvent: jest.fn(async () => ({ status: "PUBLISHED", isPublic: true, cancelRequestedAt: null, highDemand: false, maxTicketsPerAccount: null })),
      purchaseCheck: jest.fn(async () => ({ discountPercent: 0, presale: false, artistName: null })),
      reserveTicketType: jest.fn(async () => ({ price: 500_000, discount: 100_000, promotionName: "Giáng sinh" })),
      holdSeatsBatch: jest.fn(async (ids: string[]) => ids.map((seatId) => ({ seatId, price: 800_000, discount: 0, promotionName: null }))),
    };
    const activity = { record: jest.fn(async () => undefined) };
    const metrics = { ordersCreatedTotal: { inc: jest.fn() } };
    const config = { get: jest.fn(() => undefined) };
    service = new CartService(prisma, activity as any, eventClient, metrics as any, config as any);
  });

  const created = () => prisma.order.create.mock.calls[0][0].data;

  it("takes the promotion off every ticket and names it on the order", async () => {
    await service.holdCart("u1", { eventId: "e1", items: [{ ticketTypeId: "std", quantity: 2 }] } as any);
    expect(created()).toMatchObject({ subtotal: 1_000_000, discountAmount: 200_000, discountCode: "Giáng sinh", memberDiscountAmount: 0, totalAmount: 800_000 });
    // Items keep the list price; the discount lives on the order.
    expect(created().items.create.map((i: any) => i.price)).toEqual([500_000, 500_000]);
  });

  it("applies a membership discount after the promotion", async () => {
    eventClient.purchaseCheck.mockResolvedValue({ discountPercent: 10, presale: false, artistName: "A" });
    await service.holdCart("u1", { eventId: "e1", items: [{ ticketTypeId: "std", quantity: 1 }] } as any);
    expect(created()).toMatchObject({ subtotal: 500_000, discountAmount: 100_000, memberDiscountAmount: 40_000, totalAmount: 360_000 });
  });

  it("leaves an order without a promotion untouched", async () => {
    await service.holdCart("u1", { eventId: "e1", items: [{ seatId: "s1" }, { seatId: "s2" }] } as any);
    expect(created()).toMatchObject({ subtotal: 1_600_000, discountAmount: 0, discountCode: null, totalAmount: 1_600_000 });
  });
});
