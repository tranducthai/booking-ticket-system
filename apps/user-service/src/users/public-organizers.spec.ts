import { UsersService } from "./users.service";

describe("UsersService.listPublicOrganizers (GET /organizers)", () => {
  const rows = [{ id: "o1", fullName: "VNStage Live", avatarUrl: null, organizerDescription: "Đơn vị tổ chức hòa nhạc.", isOrganizerVerified: true, createdAt: new Date() }];
  let prisma: any;
  let service: UsersService;

  beforeEach(() => {
    prisma = { user: { findMany: jest.fn(async () => rows), count: jest.fn(async () => 31) } };
    service = new UsersService(prisma, {} as any, {} as any, {} as any);
  });

  it("lists only verified, active organizer accounts, A→Z, paged", async () => {
    await expect(service.listPublicOrganizers({ page: 2, limit: 24 })).resolves.toEqual({ data: rows, page: 2, limit: 24, total: 31 });
    const args = prisma.user.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ role: "ORGANIZER", isOrganizerVerified: true, isLocked: false, deletedAt: null, deletionRequestedAt: null });
    expect(args.orderBy).toEqual([{ fullName: "asc" }, { id: "asc" }]);
    expect(args).toMatchObject({ skip: 24, take: 24 });
    // Public: no email, phone or other account fields.
    expect(Object.keys(args.select).sort()).toEqual(["avatarUrl", "createdAt", "fullName", "id", "isOrganizerVerified", "organizerDescription"]);
  });

  it("filters by name, case-insensitive", async () => {
    await service.listPublicOrganizers({ q: "vnstage" });
    expect(prisma.user.findMany.mock.calls[0][0].where.fullName).toEqual({ contains: "vnstage", mode: "insensitive" });
    expect(prisma.user.count.mock.calls[0][0].where.fullName).toEqual({ contains: "vnstage", mode: "insensitive" });
  });
});
