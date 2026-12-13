import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { Role } from "../auth/role";
import { WaitingRoomService } from "./waiting-room.service";

/**
 * "Locked" (423) rather than a plain 403 — this isn't a permissions
 * failure, it's "come back once the waiting room lets you in".
 */
export class WaitingRoomLockedException extends HttpException {
  constructor(eventId: string) {
    super({ statusCode: 423, error: "WaitingRoom", message: "Sự kiện đang bán qua phòng chờ — vui lòng xếp hàng", eventId }, HttpStatus.LOCKED);
  }
}

/**
 * Applied to the seat-map state route: while an event sells through the waiting room, only buyers it has let in
 * see live seat availability. The event page itself stays readable for everyone — its ticket section turns into
 * the "Vào phòng chờ" button instead (apps/web EventDetailPage).
 */
@Injectable()
export class WaitingRoomGuard implements CanActivate {
  constructor(private readonly waitingRoom: WaitingRoomService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const eventId: string | undefined = request.params.eventId ?? request.params.id;
    if (!eventId) return true;

    await this.waitingRoom.noteArrival(eventId);
    if (!(await this.waitingRoom.gateInfo(eventId)).gated) return true;

    // Organizer/admin screens (e.g. the organizer's sales breakdown) read seat status too; they don't buy.
    const role = request.headers["x-user-role"] as Role | undefined;
    if (role === Role.ORGANIZER || role === Role.ADMIN) return true;

    const userId = request.headers["x-user-id"] as string | undefined;
    if (!userId || !(await this.waitingRoom.isAdmitted(eventId, userId))) {
      throw new WaitingRoomLockedException(eventId);
    }
    return true;
  }
}
