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

  it("searches by name through the accent-free index, best match first, still only listable organizers", async () => {
    const vn = { ...rows[0], id: "o1" };
    const sw = { ...rows[0], id: "o2", fullName: "SoundWave Concerts" };
    prisma.$queryRaw = jest.fn(async () => [{ id: "o2" }, { id: "o1" }]);
    prisma.user.findMany = jest.fn(async () => [vn, sw]);
    const out = await service.listPublicOrganizers({ q: "Sóund" });
    expect(out.data.map((o: { id: string }) => o.id)).toEqual(["o2", "o1"]); // the raw query's order
    expect(out.total).toBe(2);
    const sql = prisma.$queryRaw.mock.calls[0];
    expect(sql.slice(1)).toContain("%sound%"); // folded, accents dropped
    expect(prisma.user.findMany.mock.calls[0][0].where).toMatchObject({ role: "ORGANIZER", isOrganizerVerified: true, isLocked: false, id: { in: ["o2", "o1"] } });
  });

  it("a query with no letters or digits matches nothing", async () => {
    prisma.$queryRaw = jest.fn();
    prisma.user.findMany = jest.fn(async () => []);
    expect((await service.listPublicOrganizers({ q: "!!" })).total).toBe(0);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
