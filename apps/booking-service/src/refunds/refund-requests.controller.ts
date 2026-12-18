import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { CurrentActor } from "../auth/current-actor.decorator";
import { RequireAuthGuard } from "../auth/require-auth.guard";
import { Role } from "../auth/role";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CreateRefundRequestDto } from "./dto/create-refund-request.dto";
import { ListRefundRequestsDto } from "./dto/list-refund-requests.dto";
import { RejectRefundRequestDto } from "./dto/reject-refund-request.dto";
import { RefundRequestsService } from "./refund-requests.service";

/** Ticket cancel + refund requests (refund-requests.service.ts): the buyer's side, then the admin queue. */
@Controller()
@UseGuards(RequireAuthGuard)
export class RefundRequestsController {
  constructor(private readonly refunds: RefundRequestsService) {}

  /** Amount, deadline and the latest request for one of the caller's tickets. */
  @Get("orders/tickets/:ticketId/refund")
  forTicket(@Param("ticketId", ParseUUIDPipe) ticketId: string, @CurrentActor() actor: { userId: string }) {
    return this.refunds.forTicket(ticketId, actor.userId);
  }

  @Post("orders/tickets/:ticketId/refund-requests")
  create(@Param("ticketId", ParseUUIDPipe) ticketId: string, @CurrentActor() actor: { userId: string }, @Body() dto: CreateRefundRequestDto) {
    return this.refunds.create(ticketId, actor.userId, dto);
  }

  /** The caller's requests still waiting for an admin — "Vé của tôi" marks those tickets. */
  @Get("refund-requests/mine")
  mine(@CurrentActor() actor: { userId: string }) {
    return this.refunds.minePending(actor.userId);
  }

  @Post("refund-requests/:id/withdraw")
  withdraw(@Param("id", ParseUUIDPipe) id: string, @CurrentActor() actor: { userId: string }) {
    return this.refunds.withdraw(id, actor.userId);
  }

  @Get("refund-requests")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  list(@Query() query: ListRefundRequestsDto) {
    return this.refunds.list(query);
  }

  /** The admin has transferred the money: approve = cancel the ticket and tell the buyer. */
  @Post("refund-requests/:id/approve")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  approve(@Param("id", ParseUUIDPipe) id: string, @CurrentActor() actor: { userId: string }) {
    return this.refunds.approve(id, actor.userId);
  }

  @Post("refund-requests/:id/reject")
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  reject(@Param("id", ParseUUIDPipe) id: string, @CurrentActor() actor: { userId: string }, @Body() dto: RejectRefundRequestDto) {
    return this.refunds.reject(id, actor.userId, dto.reason);
  }
}
