import { Prisma } from "../generated/prisma";
import { EventsService } from "./events.service";

describe("EventsService.search with a keyword", () => {
  const ev = (id: string, day: number) => ({ id, title: id, startTime: new Date(`2027-01-${String(day).padStart(2, "0")}T12:00:00Z`), category: null });
  let prisma: any;
  let service: EventsService;

  beforeEach(() => {
    prisma = {
      table: (n: string) => Prisma.raw(`"public"."${n}"`),
      $queryRaw: jest.fn(async () => [
        { id: "late-but-best", rank: 0.9 },
        { id: "early-weak", rank: 0.2 },
      ]),
      event: { findMany: jest.fn(async () => [ev("early-weak", 2), ev("late-but-best", 20)]) },
    };
    const redis: any = { get: jest.fn(async () => null), set: jest.fn(async () => "OK") };
    const promotions: any = { withBadges: async (rows: unknown[]) => rows };
    service = new EventsService(prisma, redis, {} as any, promotions);
  });

  it("filters to the full-text matches and, sorted by relevance, puts the best match first", async () => {
    const out = await service.search({ keyword: "Hòa nh", sort: "relevance", limit: 5 } as any);
    expect(out.data.map((e: { id: string }) => e.id)).toEqual(["late-but-best", "early-weak"]);
    expect(out.hasMore).toBe(false);
    const where = prisma.event.findMany.mock.calls[0][0].where.AND;
    expect(where).toContainEqual({ id: { in: ["late-but-best", "early-weak"] } });
    // The words reach SQL folded and as a prefix query, as bound parameters.
    const values = (Prisma.sql as any)(...prisma.$queryRaw.mock.calls[0]).values;
    expect(values).toContain("hoa & nh:*");
  });

  it("keeps date order and cursor pagination by default", async () => {
    await service.search({ keyword: "ha noi", limit: 5 } as any);
    expect(prisma.event.findMany.mock.calls[0][0].orderBy).toEqual([{ startTime: "asc" }, { id: "asc" }]);
  });

  it("a keyword with no letters or digits finds nothing, without querying the index", async () => {
    await service.search({ keyword: "!!!", limit: 5 } as any);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(prisma.event.findMany.mock.calls[0][0].where.AND).toContainEqual({ id: { in: [] } });
  });
});
