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
 * An organizer edits an event only while it is theirs to work on: a draft, or one sent back (REJECTED).
 * From the moment it is submitted for approval (PENDING_APPROVAL, then PUBLISHED) only an admin may
 * change it — the admin reviews exactly what was submitted. (Cancelling is a separate flow.) 403 otherwise.
 */
export function assertEditable(event: { status: string }, actor: Manager): void {
  if (actor.role === Role.ADMIN) return;
  if (event.status === "PENDING_APPROVAL") {
    throw new ForbiddenException("Sự kiện đã gửi duyệt — chỉ quản trị viên được chỉnh sửa");
  }
  if (event.status === "PUBLISHED") {
    throw new ForbiddenException("Sự kiện đã được duyệt — chỉ quản trị viên được chỉnh sửa");
  }
}
