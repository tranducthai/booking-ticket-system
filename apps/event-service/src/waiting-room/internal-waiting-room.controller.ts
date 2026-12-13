import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { IsString, MinLength } from "class-validator";
import { InternalTokenGuard } from "../common/internal-token.guard";
import { WaitingRoomService } from "./waiting-room.service";

class CompleteTurnDto {
  @IsString()
  @MinLength(1)
  userId!: string;
}

/**
 * booking-service checks admission before holding tickets for a gated event — otherwise a bot could skip the
 * queue and POST /cart/hold directly — and hands the buyer's slot back once the hold went through.
 */
@Controller("internal/waiting-room")
@UseGuards(InternalTokenGuard)
export class InternalWaitingRoomController {
  constructor(private readonly waitingRoom: WaitingRoomService) {}

  @Get(":eventId/admitted")
  async admitted(@Param("eventId") eventId: string, @Query("userId") userId?: string) {
    return { admitted: !!userId && (await this.waitingRoom.isAdmitted(eventId, userId)) };
  }

  @Post(":eventId/complete")
  @HttpCode(204)
  async complete(@Param("eventId") eventId: string, @Body() dto: CompleteTurnDto) {
    await this.waitingRoom.completeTurn(eventId, dto.userId);
  }
}
