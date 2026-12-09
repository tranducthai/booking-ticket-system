import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { CurrentActor } from "../auth/current-actor.decorator";
import { RequireAuthGuard } from "../auth/require-auth.guard";
import { Role } from "../auth/role";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { UserServiceClient } from "../user-client/user-service.client";
import { CreateListingDto } from "./dto/create-listing.dto";
import { ListListingsDto } from "./dto/list-listings.dto";
import { ListPayoutsDto } from "./dto/list-payouts.dto";
import { RESALE_FEE_PERCENT, ResaleService } from "./resale.service";

/** "Bán lại vé" — the marketplace is public; listing, withdrawing and buying need an account. */
@Controller("resale")
export class ResaleController {
  constructor(
    private readonly resale: ResaleService,
    private readonly users: UserServiceClient,
  ) {}

  @Get("listings")
  list(@Query() q: ListListingsDto) {
    return this.resale.listPublic(q.eventId, q.page, q.limit);
  }

  /** Must stay above "listings/:id" routes. */
  @Get("listings/mine")
  @UseGuards(RequireAuthGuard)
  mine(@CurrentActor() actor: { userId: string }) {
    return this.resale.listMine(actor.userId);
  }

  @Get("listings/:id")
  one(@Param("id") id: string) {
    return this.resale.getPublic(id);
  }

  /** What the platform owes resale sellers, with who to pay. */
  @Get("payouts")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async payouts(@Query() q: ListPayoutsDto) {
    const result = await this.resale.listPayouts(q.status === "paid", q.page, q.limit);
    const sellers = new Map(await Promise.all([...new Set(result.data.map((l) => l.sellerId))].map(async (id) => [id, await this.users.contact(id)] as const)));
    return { ...result, data: result.data.map((l) => ({ ...l, seller: sellers.get(l.sellerId) ?? null })) };
  }

  @Patch("payouts/:id/paid")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  markPaid(@Param("id") id: string, @CurrentActor() actor: { userId: string }) {
    return this.resale.markPaidOut(id, actor.userId);
  }

  @Get("config")
  config() {
    return { feePercent: RESALE_FEE_PERCENT };
  }

  @Post("listings")
  @UseGuards(RequireAuthGuard)
  create(@CurrentActor() actor: { userId: string }, @Body() dto: CreateListingDto) {
    return this.resale.createListing(actor.userId, dto.ticketId, dto.price);
  }

  @Delete("listings/:id")
  @UseGuards(RequireAuthGuard)
  cancel(@Param("id") id: string, @CurrentActor() actor: { userId: string }) {
    return this.resale.cancelListing(id, actor.userId);
  }

  /** Reserve the ticket and open a RESALE order — pay it at /checkout/:orderId like any order. */
  @Post("listings/:id/buy")
  @UseGuards(RequireAuthGuard)
  async buy(@Param("id") id: string, @CurrentActor() actor: { userId: string }) {
    await this.users.assertHasNationalId(actor.userId);
    return this.resale.buy(id, actor.userId);
  }
}
