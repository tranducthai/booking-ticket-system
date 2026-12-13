import { Controller, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentActor } from "../auth/current-actor.decorator";
import { RequireAuthGuard } from "../auth/require-auth.guard";
import { WaitingRoomService } from "./waiting-room.service";

@Controller("events/:eventId/waiting-room")
export class WaitingRoomController {
  constructor(private readonly waitingRoom: WaitingRoomService) {}

  /**
   * Anyone may ask whether the event sells through the waiting room and when it opens; a signed-in caller also
   * gets their own place. Polling it is the heartbeat that keeps a queued user's place.
   */
  @Get("status")
  status(@Param("eventId") eventId: string, @CurrentActor() actor: { userId: string | null }) {
    return this.waitingRoom.status(eventId, actor.userId);
  }

  @Post("join")
  @UseGuards(RequireAuthGuard)
  join(@Param("eventId") eventId: string, @CurrentActor() actor: { userId: string }) {
    return this.waitingRoom.join(eventId, actor.userId);
  }

  @Post("leave")
  @HttpCode(204)
  @UseGuards(RequireAuthGuard)
  async leave(@Param("eventId") eventId: string, @CurrentActor() actor: { userId: string }) {
    await this.waitingRoom.leave(eventId, actor.userId);
  }
}
