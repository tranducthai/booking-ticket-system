import { ForbiddenException } from "@nestjs/common";
import { Role } from "./role";

/**
 * Who may change an event and everything hanging off it (ticket types, seat
 * map, lineup): the organizer who owns it, or an admin —
 * admins create events on behalf of a partner organizer and manage any
 * event afterwards. The event itself always stays owned by the organizer.
 */
export interface Manager {
  userId: string;
  role?: Role | string | null;
}

export function canManage(organizerId: string, actor: Manager): boolean {
  return actor.role === Role.ADMIN || organizerId === actor.userId;
}

/**
 * Once an event is approved and on sale, only an admin may change it — an organizer edits while it is a
 * draft / waiting for approval / rejected. (Cancelling is a separate flow.) Throws 403 otherwise.
 */
export function assertEditable(event: { status: string }, actor: Manager): void {
  if (event.status === "PUBLISHED" && actor.role !== Role.ADMIN) {
    throw new ForbiddenException("Sự kiện đã được duyệt — chỉ quản trị viên được chỉnh sửa");
  }
}
