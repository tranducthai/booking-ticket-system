import { Body, Controller, Get, Header, Headers, HttpCode, NotFoundException, Param, Post, Req, Res, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import { CurrentActor, Actor } from "../auth/current-actor.decorator";
import { RequireAuthGuard } from "../auth/require-auth.guard";
import { PaymentGatewayResolver } from "../gateway/payment-gateway.resolver";
import { CreatePaymentDto } from "./dto/create-payment.dto";
import { MockCompleteDto } from "./dto/mock-complete.dto";
import { PaymentsService } from "./payments.service";

@Controller("payments")
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly config: ConfigService,
    private readonly gatewayResolver: PaymentGatewayResolver,
  ) {}

  @Post()
  @UseGuards(RequireAuthGuard)
  create(@CurrentActor() actor: Actor, @Body() dto: CreatePaymentDto) {
    return this.paymentsService.create(actor, dto);
  }

  @Get(":id")
  @UseGuards(RequireAuthGuard)
  findOne(@Param("id") id: string, @CurrentActor() actor: Actor) {
    return this.paymentsService.findOwned(id, actor);
  }

  /**
   * docs/spec/08-api-contracts.md §4 — async gateway callback, no user auth
   * (the gateway's signature IS the authentication, verified inside the
   * service). `:provider` is one of GATEWAY_METHODS ("vnpay", "momo",
   * "paypal", "sepay") for a real integration. Headers are passed through
   * because SePay authenticates with `Authorization: Apikey ...` instead of
   * a body signature; 200 (not Nest's POST default 201) because that's what
   * SePay's docs show, though it accepts either.
   */
  @Post("webhook/:provider")
  @HttpCode(200)
  webhook(
    @Param("provider") provider: string,
    @Body() body: Record<string, string>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.paymentsService.handleWebhook(provider, body, headers);
  }

  /**
   * Browser redirect back from the gateway's own checkout page — every real
   * gateway here (VNPay/MoMo/PayPal) sends the shopper's browser back to
   * this URL with its outcome in the query string, distinct from the
   * server-to-server POST webhook above (see payments.service.ts
   * handleReturn's doc comment on why both exist). Not user-authenticated
   * for the same reason the webhook isn't: the gateway's own signature (or,
   * for PayPal, the capture call itself) is what's actually being trusted.
   */
  @Get("return/:provider")
  async handleReturn(@Param("provider") provider: string, @Req() req: Request, @Res() res: Response) {
    const frontendUrl = this.config.get<string>("FRONTEND_URL") ?? "http://localhost:3000";
    try {
      const payment = await this.paymentsService.handleReturn(provider, req.query as Record<string, string>);
      // Matches mock-complete's own "success"/"fail" values below — CheckoutPage
      // only checks ?ket-qua= for presence, not its exact value, but keep them consistent regardless.
      const outcome = payment.status === "SUCCEEDED" ? "success" : "fail";
      res.redirect(303, `${frontendUrl}/checkout/${payment.orderId}?ket-qua=${outcome}`);
    } catch {
      // No orderId to route back to if the callback itself couldn't be
      // resolved (unknown payment, bad signature) — send the shopper
      // somewhere sane rather than a raw 400/404 with no context.
      res.redirect(303, `${frontendUrl}/orders`);
    }
  }

  /**
   * Dev/demo only — see gateway/mock.gateway.ts. Renders two links that
   * hit mockComplete below, standing in for a real gateway's checkout page
   * until apps/web (Phase 7b) exists.
   */
  @Get(":id/mock")
  @Header("content-type", "text/html; charset=utf-8")
  mockPage(@Param("id") id: string, @Req() req: Request) {
    this.ensureMockAllowed();
    const base = `${req.protocol}://${req.get("host")}`;
    // :id is attacker-controlled and lands in HTML/attributes below — only a UUID is a real payment id anyway.
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new NotFoundException();
    return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Thanh toán thử nghiệm</title></head>
    <body style="font-family:system-ui,sans-serif;max-width:420px;margin:15vh auto;padding:0 20px;text-align:center;color:#1b2330">
      <h2 style="margin:0 0 8px">Thanh toán thử nghiệm</h2>
      <p style="color:#5d6879;margin:0 0 28px">Cổng thanh toán mô phỏng — bấm nút bên dưới để thanh toán ngay, không mất tiền thật.</p>
      <form method="post" action="${base}/payments/${id}/mock-complete">
        <input type="hidden" name="outcome" value="success" />
        <button type="submit" style="width:100%;padding:16px;font-size:18px;font-weight:700;background:#e8462a;color:#fff;border:0;border-radius:12px;cursor:pointer">Thanh toán</button>
      </form>
      <form method="post" action="${base}/payments/${id}/mock-complete" style="margin-top:12px">
        <input type="hidden" name="outcome" value="fail" />
        <button type="submit" style="width:100%;padding:12px;font-size:15px;background:#eef0f4;color:#5d6879;border:0;border-radius:12px;cursor:pointer">Hủy thanh toán</button>
      </form>
    </body></html>`;
  }

  @Post(":id/mock-complete")
  async mockComplete(@Param("id") id: string, @Body() dto: MockCompleteDto, @Res() res: Response) {
    this.ensureMockAllowed();
    const payment = await this.paymentsService.completeMock(id, dto.outcome);
    const frontendUrl = this.config.get<string>("FRONTEND_URL") ?? "http://localhost:3000";
    res.redirect(303, `${frontendUrl}/checkout/${payment.orderId}?ket-qua=${dto.outcome}`);
  }

  /** Both mock-only routes above 404 once PAYMENT_GATEWAY_MODE=live with no PAYMENT_MOCK_METHODS — see PaymentGatewayResolver.forProvider's doc comment on why. */
  private ensureMockAllowed(): void {
    if (!this.gatewayResolver.mockEnabled) {
      throw new NotFoundException();
    }
  }
}
