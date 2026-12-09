import { PaymentGatewayResolver } from "./payment-gateway.resolver";

const build = (env: Record<string, string>) => {
  const mock = { name: "mock" } as any;
  const real = (name: string) => ({ name }) as any;
  const resolver = new PaymentGatewayResolver({ get: (k: string) => env[k] } as any, mock, real("vnpay"), real("momo"), real("paypal"), real("sepay"));
  return { resolver, mock };
};

describe("PaymentGatewayResolver — PAYMENT_MOCK_METHODS", () => {
  it("keeps the listed methods simulated while live, and SePay real", () => {
    const { resolver, mock } = build({ PAYMENT_GATEWAY_MODE: "live", PAYMENT_MOCK_METHODS: "vnpay, momo,paypal" });
    expect(resolver.forMethod("vnpay")).toBe(mock);
    expect(resolver.forMethod("momo")).toBe(mock);
    expect(resolver.forMethod("paypal")).toBe(mock);
    expect(resolver.forMethod("sepay")).not.toBe(mock);
    expect(resolver.isMockMethod("sepay")).toBe(false);
    expect(resolver.isMockMethod("momo")).toBe(true);
    expect(resolver.mockEnabled).toBe(true);
  });

  it("has no simulated checkout while live with nothing listed", () => {
    const { resolver } = build({ PAYMENT_GATEWAY_MODE: "live" });
    expect(resolver.mockEnabled).toBe(false);
    expect(resolver.isMockMethod("momo")).toBe(false);
  });

  it("never exposes the mock webhook provider while live (it would let anyone fake-complete a real transfer)", () => {
    const { resolver } = build({ PAYMENT_GATEWAY_MODE: "live", PAYMENT_MOCK_METHODS: "vnpay" });
    expect(() => resolver.forProvider("mock")).toThrow();
  });

  it("simulates everything in mock mode", () => {
    const { resolver, mock } = build({ PAYMENT_GATEWAY_MODE: "mock" });
    expect(resolver.forMethod("sepay")).toBe(mock);
  });
});
