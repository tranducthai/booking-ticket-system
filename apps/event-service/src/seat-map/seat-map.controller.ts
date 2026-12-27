import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { CurrentActor } from "../auth/current-actor.decorator";
import { RequireAuthGuard } from "../auth/require-auth.guard";
import { Role } from "../auth/role";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CreateSeatMapDto } from "./dto/create-seat-map.dto";
import { SeatMapService } from "./seat-map.service";
import { LogActivity } from "../activity-log/log-activity.decorator";

@Controller()
export class SeatMapController {
  constructor(private readonly seatMapService: SeatMapService) {}

  @Post("events/:eventId/seat-map")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN)
  @LogActivity({ action: "seat_map.saved", targetType: "seat_map", summary: () => "Tạo/thay sơ đồ chỗ ngồi" })
  createOrReplace(
    @Param("eventId") eventId: string,
    @CurrentActor() actor: { userId: string; role: Role },
    @Body() dto: CreateSeatMapDto,
  ) {
    return this.seatMapService.createOrReplace(eventId, actor, dto);
  }

  /** docs/spec/08-api-contracts.md §2 — immutable structure, CDN + Redis cached. */
  @Get("events/:eventId/seat-map/layout")
  getLayout(@Param("eventId") eventId: string) {
    return this.seatMapService.getLayout(eventId);
  }

  /**
   * docs/spec/08-api-contracts.md §2 — volatile per-seat status, served from the Redis snapshot; poll every 2-3s.
   * Open to everyone, waiting room or not: buyers pick seats first and queue when they press "Mua vé" — the hold
   * (booking-service) is what requires being let in.
   */
  @Get("events/:eventId/seat-map/state")
  getState(@Param("eventId") eventId: string) {
    return this.seatMapService.getState(eventId);
  }

  @Patch("seats/:id/block")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN)
  block(@Param("id") id: string, @CurrentActor() actor: { userId: string; role: Role }) {
    return this.seatMapService.blockSeat(id, actor);
  }
}
