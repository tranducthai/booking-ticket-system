import { PaymentStatus } from "../generated/prisma";
import { PaymentsService } from "./payments.service";

/** The webhook, the browser return and the reconciliation cron can report the same payment at the same moment. */
describe("PaymentsService outcome is applied once", () => {
  let row: any;
  let prisma: any;
  let rabbit: { publish: jest.Mock };
  let service: PaymentsService;

  beforeEach(() => {
    row = { id: "p1", orderId: "o1", amount: 500_000, method: "vnpay", status: PaymentStatus.PENDING, gatewayTxnId: null };
    prisma = {
      payment: {
        // Every caller reads PENDING before anyone writes — the race the conditional update has to win.
        findUnique: jest.fn(async () => ({ ...row })),
        findUniqueOrThrow: jest.fn(async () => ({ ...row, status: PaymentStatus.PENDING })),
        updateMany: jest.fn(async ({ where, data }: any) => {
          if (row.status !== where.status) return { count: 0 };
          Object.assign(row, data);
          return { count: 1 };
        }),
      },
    };
    rabbit = { publish: jest.fn(async () => undefined) };
    const metrics = { paymentsSucceededTotal: { inc: jest.fn() }, paymentsFailedTotal: { inc: jest.fn() } };
    const resolver = { isMockMethod: () => true };
    service = new PaymentsService(prisma, { record: jest.fn(async () => undefined) } as any, {} as any, rabbit as any, resolver as any, metrics as any);
  });

  it("publishes PaymentSucceeded once when two confirmations race", async () => {
    await Promise.all([service.completeMock("p1", "success"), service.completeMock("p1", "success")]);
    expect(row.status).toBe(PaymentStatus.SUCCEEDED);
    expect(rabbit.publish).toHaveBeenCalledTimes(1);
  });

  it("does not let a late failure overwrite a success", async () => {
    await Promise.all([service.completeMock("p1", "success"), service.completeMock("p1", "fail")]);
    expect(rabbit.publish).toHaveBeenCalledTimes(1);
    expect(row.status).not.toBe(PaymentStatus.PENDING);
  });
});
