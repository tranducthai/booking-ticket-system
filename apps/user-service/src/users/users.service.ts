import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { Prisma } from "../generated/prisma";
import { searchWords, TYPO_SIMILARITY, useTrigram } from "../search/search-text";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { PiiCipher, toIsoDate } from "../crypto/pii-cipher";
import { PrismaService } from "../prisma/prisma.service";
import { SessionService } from "../sessions/session.service";
import { CreateCheckerDto } from "./dto/create-checker.dto";
import { CreateAccountDto } from "./dto/create-account.dto";
import { ListOrganizersQueryDto } from "./dto/list-organizers-query.dto";
import { UpdateMeDto } from "./dto/update-me.dto";
import { UpdatePartnerDto } from "./dto/update-partner.dto";

// Never select passwordHash into anything that leaves this service.
const PUBLIC_SELECT = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  avatarUrl: true,
  dateOfBirth: true,
  gender: true,
  organizerDescription: true,
  role: true,
  isOrganizerVerified: true,
  isLocked: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

// The owner's own view (GET /users/me) and the internal lookup: also carries the CCCD, which admin listings do not.
const SELF_SELECT = { ...PUBLIC_SELECT, nationalId: true } as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly sessions: SessionService,
    private readonly cipher: PiiCipher,
  ) {}

  async contacts(ids: string[]) {
    if (ids.length === 0) return [];
    return this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, email: true, phone: true } });
  }

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: SELF_SELECT });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user;
  }

  /** Public organizer page: an organizer account that is still usable (not locked, not deleted or pending deletion). */
  /**
   * Public organizer directory: verified, active organizer accounts — the same fields as the organizer page.
   * Unverified, locked or deleting accounts never show.
   */
  async listPublicOrganizers(query: ListOrganizersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const where: Prisma.UserWhereInput = {
      role: "ORGANIZER",
      isOrganizerVerified: true,
      isLocked: false,
      deletedAt: null,
      deletionRequestedAt: null,
    };
    const select = { id: true, fullName: true, avatarUrl: true, organizerDescription: true, isOrganizerVerified: true, createdAt: true } as const;
    if (query.q) {
      // Best name matches first (see organizerNameMatches), still only the organizers listed below.
      const ranked = await this.organizerNameMatches(query.q);
      const rank = new Map(ranked.map((id, i) => [id, i]));
      const all = await this.prisma.user.findMany({ where: { ...where, id: { in: ranked } }, select });
      all.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
      return { data: all.slice((page - 1) * limit, page * limit), page, limit, total: all.length };
    }
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select,
        orderBy: [{ fullName: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  /**
   * Organizer account ids whose name matches, best first: accents optional ("vnstage", "ha noi"), any part of the name,
   * small typos tolerated from 4 characters (pg_trgm word similarity). Ranked: starts with the query, contains it, then
   * by similarity. searchName is kept by a trigger (migration 20261217150000_user_search_name).
   */
  private async organizerNameMatches(q: string): Promise<string[]> {
    const folded = searchWords(q).join(" ");
    if (!folded) return [];
    const typo = useTrigram(q);
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "User"
       WHERE role = 'ORGANIZER'
         AND ("searchName" LIKE ${"%" + folded + "%"} ${typo ? Prisma.sql`OR word_similarity(${folded}, coalesce("searchName", '')) >= ${TYPO_SIMILARITY}` : Prisma.empty})
       ORDER BY ("searchName" LIKE ${folded + "%"}) DESC, ("searchName" LIKE ${"%" + folded + "%"}) DESC,
                word_similarity(${folded}, coalesce("searchName", '')) DESC, "fullName"
       LIMIT 200`;
    return rows.map((r) => r.id);
  }

  async findPublicOrganizer(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, role: "ORGANIZER", isLocked: false, deletedAt: null, deletionRequestedAt: null },
      select: { id: true, fullName: true, avatarUrl: true, organizerDescription: true, isOrganizerVerified: true, createdAt: true },
    });
    if (!user) throw new NotFoundException("Organizer not found");
    return user;
  }

  /** Admin creates a gate-staff ("người soát vé") account: ready to sign in, no email verification step. */
  /** A buyer or an admin account made by an admin, ready to sign in with the given password. */
  async createAccount(dto: CreateAccountDto, adminId: string) {
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new ConflictException("Email đã được đăng ký");
    }
    const buyer = dto.role === "CUSTOMER";
    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email: dto.email,
          fullName: dto.fullName,
          passwordHash: await bcrypt.hash(dto.password, 10),
          role: dto.role,
          phone: dto.phone,
          ...(buyer ? { nationalId: dto.nationalId, dateOfBirth: dto.dateOfBirth && toIsoDate(dto.dateOfBirth) } : {}),
          emailVerifiedAt: new Date(),
        },
        select: PUBLIC_SELECT,
      });
    } catch (err) {
      // phone is unique too.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new ConflictException("Email hoặc số điện thoại đã được dùng bởi tài khoản khác");
      }
      throw err;
    }
    await this.activity.record({
      actorId: adminId,
      action: buyer ? "user.customer_created" : "user.admin_created",
      targetType: "user",
      targetId: user.id,
      summary: `Tạo tài khoản ${buyer ? "khách hàng" : "quản trị viên"} ${user.email}`,
    });
    return user;
  }

  async createChecker(dto: CreateCheckerDto, adminId: string) {
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new ConflictException("Email đã được đăng ký");
    }
    const user = await this.prisma.user.create({
      data: { email: dto.email, fullName: dto.fullName, passwordHash: await bcrypt.hash(dto.password, 10), role: "CHECKER", emailVerifiedAt: new Date() },
      select: PUBLIC_SELECT,
    });
    await this.activity.record({
      actorId: adminId,
      action: "user.checker_created",
      targetType: "user",
      targetId: user.id,
      summary: `Tạo tài khoản người soát vé ${user.email}`,
    });
    return user;
  }

  async updateMe(id: string, dto: UpdateMeDto) {
    let user;
    try {
      const { dateOfBirth, ...rest } = dto;
      const data = { ...rest, ...(dateOfBirth !== undefined ? { dateOfBirth: dateOfBirth && toIsoDate(dateOfBirth) } : {}) };
      user = await this.prisma.user.update({ where: { id }, data, select: SELF_SELECT });
    } catch (err) {
      // phone is unique: saving a number another account already uses is the user's mistake, not a server fault.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new ConflictException("Số điện thoại này đã được dùng bởi tài khoản khác");
      }
      throw err;
    }
    // Field NAMES only — the values (phone, name) are personal data the log doesn't need.
    await this.activity.record({
      actorId: id,
      action: "user.profile_updated",
      targetType: "user",
      targetId: id,
      subjectUserId: id,
      summary: "Cập nhật thông tin cá nhân",
      metadata: { fields: Object.keys(dto) },
    });
    return user;
  }

  /** docs/spec/08-api-contracts.md §1 "GET /users | admin". Not implemented in Phase 1 — added alongside the admin frontend panel (Phase 7b). */
  async listForAdmin(page: number, limit: number, role?: "CUSTOMER" | "ORGANIZER" | "ADMIN" | "CHECKER", q?: string) {
    const term = q?.trim();
    const where: Prisma.UserWhereInput = {
      ...(role ? { role } : {}),
      ...(term
        ? {
            OR: [
              { email: { contains: term, mode: "insensitive" } },
              { fullName: { contains: term, mode: "insensitive" } },
              // The phone is stored encrypted: only a whole number can be matched, through its blind index.
              { phoneHash: this.cipher.phoneIndex(term) },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: PUBLIC_SELECT,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  async setLocked(id: string, isLocked: boolean, adminId: string) {
    const user = await this.prisma.user.update({ where: { id }, data: { isLocked }, select: PUBLIC_SELECT });
    // A lock takes effect now, not when the user's access token happens to expire.
    if (isLocked) await this.sessions.revokeAllForUser(id, "locked");
    await this.activity.record({
      actorId: adminId,
      actorRole: "ADMIN",
      action: isLocked ? "user.locked" : "user.unlocked",
      targetType: "user",
      targetId: id,
      subjectUserId: id,
      summary: `${isLocked ? "Khóa" : "Mở khóa"} tài khoản ${user.email}`,
    });
    return user;
  }

  /** Admin edits a partner organizer's contact info. Only ORGANIZER accounts — other roles manage their own profile. */
  async updatePartner(id: string, dto: UpdatePartnerDto, adminId: string) {
    const target = await this.prisma.user.findUnique({ where: { id }, select: { role: true } });
    if (!target || target.role !== "ORGANIZER") throw new NotFoundException("Partner not found");
    const user = await this.prisma.user.update({ where: { id }, data: dto, select: PUBLIC_SELECT });
    await this.activity.record({
      actorId: adminId,
      actorRole: "ADMIN",
      action: "user.partner_updated",
      targetType: "user",
      targetId: id,
      subjectUserId: id,
      summary: `Sửa thông tin đối tác ${user.fullName} (${user.email})`,
      metadata: { fields: Object.keys(dto) },
    });
    return user;
  }

  async verifyOrganizer(id: string, adminId: string) {
    const user = await this.prisma.user.update({
      where: { id },
      data: { role: "ORGANIZER", isOrganizerVerified: true },
      select: PUBLIC_SELECT,
    });
    await this.activity.record({
      actorId: adminId,
      actorRole: "ADMIN",
      action: "user.organizer_verified",
      targetType: "user",
      targetId: id,
      subjectUserId: id,
      summary: `Xác minh ban tổ chức ${user.email}`,
    });
    return user;
  }
}
