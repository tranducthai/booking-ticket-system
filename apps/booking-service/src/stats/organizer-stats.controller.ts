import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { CurrentActor } from "../auth/current-actor.decorator";
import { RequireAuthGuard } from "../auth/require-auth.guard";
import { Role } from "../auth/role";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { OrganizerStatsQueryDto } from "./dto/organizer-stats-query.dto";
import { OrganizerStatsService } from "./organizer-stats.service";
import { hideMoney } from "./hide-money";

/** Registered before OrdersController (module order) so "orders/organizer-stats" isn't read as "orders/:id". */
@Controller()
export class OrganizerStatsController {
  constructor(private readonly stats: OrganizerStatsService) {}

  @Get("orders/organizer-stats")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN)
  async get(@CurrentActor() actor: { userId: string; role: Role }, @Query() query: OrganizerStatsQueryDto) {
    const result = await this.stats.stats(actor, query);
    if (actor.role === Role.ADMIN) return result;
    // Rows come ordered by revenue — re-order by tickets so the order doesn't give the ranking away.
    return hideMoney({ ...result, byEvent: [...result.byEvent].sort((a, b) => b.tickets - a.tickets), byTicketType: [...result.byTicketType].sort((a, b) => b.quantity - a.quantity) });
  }
}
