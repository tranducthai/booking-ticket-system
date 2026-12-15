import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { EventsService } from "./events.service";

const ORG = { userId: "org", role: "ORGANIZER" };
const ADMIN = { userId: "a", role: "ADMIN" };

describe("EventsService authorization rules", () => {
  let event: any;
  let service: EventsService;

  beforeEach(() => {
    event = { id: "e1", organizerId: "org", status: "DRAFT", title: "T", ticketMode: "GENERAL", ticketTypes: [], showtimes: [], startTime: new Date(Date.now() + 864e5 * 30) };
    const prisma = {
      event: {
        findUnique: jest.fn(async () => event),
        update: jest.fn(async ({ data }) => Object.assign(event, data)),
      },
      seatMap: { findUnique: jest.fn(async () => null) },
    };
    const redis = { get: jest.fn(async () => null), set: jest.fn(async () => "OK"), del: jest.fn(async () => 1) };
    const promotions = { withPromotions: jest.fn(async (e: unknown) => e), withBadges: jest.fn(async (l: unknown) => l) };
    service = new EventsService(prisma as any, redis as any, { publish: jest.fn() } as any, promotions as any);
  });

  describe("findVisible (public GET /events/:id)", () => {
    it.each(["DRAFT", "PENDING_APPROVAL", "REJECTED"])("hides a %s event from strangers as 404", async (status) => {
      event.status = status;
      await expect(service.findVisible("e1", { userId: "someone", role: "CUSTOMER" })).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.findVisible("e1", { userId: null, role: null })).rejects.toBeInstanceOf(NotFoundException);
    });

    it("shows it to its organizer and to admins", async () => {
      await expect(service.findVisible("e1", { userId: "org", role: "ORGANIZER" })).resolves.toMatchObject({ id: "e1" });
      await expect(service.findVisible("e1", { userId: "a", role: "ADMIN" })).resolves.toMatchObject({ id: "e1" });
    });

    it.each(["PUBLISHED", "CANCELED"])("shows a %s event to everyone", async (status) => {
      event.status = status;
      event.isPublic = true;
      await expect(service.findVisible("e1", { userId: null, role: null })).resolves.toMatchObject({ id: "e1" });
    });
  });

  describe("restore (undo a cancellation)", () => {
    const withUpdateMany = () => {
      const prisma = (service as any).prisma;
      prisma.event.updateMany = jest.fn(async ({ where, data }) => {
        if (event.status !== where.status) return { count: 0 };
        Object.assign(event, data);
        return { count: 1 };
      });
    };

    it("brings a canceled event back as approved but not public", async () => {
      Object.assign(event, { status: "CANCELED", isPublic: true, canceledAt: new Date(), cancelReason: "mưa" });
      withUpdateMany();
      await expect(service.restore("e1")).resolves.toMatchObject({ status: "PUBLISHED", isPublic: false, canceledAt: null, cancelReason: null });
    });

    it("refuses an event that isn't canceled", async () => {
      event.status = "DRAFT";
      withUpdateMany();
      await expect(service.restore("e1")).rejects.toBeInstanceOf(BadRequestException);
      expect(event.status).toBe("DRAFT");
    });
  });

  describe("update", () => {
    it("refuses ANY edit by the organizer once the event is approved (only an admin edits an event on sale)", async () => {
      event.status = "PUBLISHED";
      await expect(service.update("e1", ORG, { description: "Thêm thông tin" })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.update("e1", ORG, { startTime: new Date() })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.update("e1", ORG, { venueName: "Elsewhere" })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("lets an admin edit an event on sale, including its venue", async () => {
      event.status = "PUBLISHED";
      await expect(service.update("e1", ADMIN, { description: "Thêm thông tin" })).resolves.toMatchObject({ description: "Thêm thông tin" });
      await expect(service.update("e1", ADMIN, { venueName: "Elsewhere" })).resolves.toMatchObject({ venueName: "Elsewhere" });
    });

    it("refuses any edit of a canceled event", async () => {
      event.status = "CANCELED";
      await expect(service.update("e1", ORG, { description: "x" })).rejects.toBeInstanceOf(BadRequestException);
    });

    it("refuses ANY edit by the organizer once the event is submitted for approval", async () => {
      event.status = "PENDING_APPROVAL";
      await expect(service.update("e1", ORG, { description: "Thêm thông tin" })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.update("e1", ADMIN, { description: "Admin sửa" })).resolves.toMatchObject({ description: "Admin sửa" });
    });

    it("lets the organizer edit again once the event is rejected", async () => {
      event.status = "REJECTED";
      await expect(service.update("e1", ORG, { venueName: "New hall" })).resolves.toMatchObject({ venueName: "New hall" });
    });

    it("lets a draft change anything", async () => {
      await expect(service.update("e1", ORG, { venueName: "New hall" })).resolves.toMatchObject({ venueName: "New hall" });
    });
  });

  describe("changing the ticket mode", () => {
    let prisma: any;
    let tiersSold: number;
    let seatsTaken: number;
    beforeEach(() => {
      tiersSold = 0;
      seatsTaken = 0;
      prisma = (service as any).prisma;
      prisma.ticketType = { count: jest.fn(async () => tiersSold), deleteMany: jest.fn(async () => ({ count: 2 })) };
      prisma.seat = { count: jest.fn(async () => seatsTaken) };
      prisma.showtime = { deleteMany: jest.fn(async () => ({ count: 1 })) };
      prisma.seatMap.deleteMany = jest.fn(async () => ({ count: 0 }));
      prisma.$transaction = jest.fn(async (fn: (tx: any) => unknown) => fn(prisma));
    });

    it("switches a saved draft and clears the old mode's setup", async () => {
      await expect(service.update("e1", ORG, { ticketMode: "SEATMAP" as any })).resolves.toMatchObject({ ticketMode: "SEATMAP" });
      expect(prisma.ticketType.deleteMany).toHaveBeenCalledWith({ where: { eventId: "e1" } });
      expect(prisma.showtime.deleteMany).toHaveBeenCalledWith({ where: { eventId: "e1" } });
      expect(prisma.seatMap.deleteMany).toHaveBeenCalledWith({ where: { eventId: "e1" } });
    });

    it("leaves the setup alone when the same mode is sent again", async () => {
      await service.update("e1", ORG, { ticketMode: "GENERAL" as any, title: "Tên mới" });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.ticketType.deleteMany).not.toHaveBeenCalled();
    });

    it("refuses once a ticket is held or sold", async () => {
      tiersSold = 1;
      await expect(service.update("e1", ORG, { ticketMode: "FREE_ENTRY" as any })).rejects.toBeInstanceOf(BadRequestException);
      tiersSold = 0;
      seatsTaken = 3;
      await expect(service.update("e1", ADMIN, { ticketMode: "SEATMAP" as any })).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.ticketType.deleteMany).not.toHaveBeenCalled();
    });

    it("lets an admin switch at any status while nothing is held or sold", async () => {
      event.status = "PUBLISHED";
      await expect(service.update("e1", ADMIN, { ticketMode: "SEATMAP" as any })).resolves.toMatchObject({ ticketMode: "SEATMAP" });
    });

    it("refuses the organizer once the event is submitted", async () => {
      event.status = "PENDING_APPROVAL";
      await expect(service.update("e1", ORG, { ticketMode: "SEATMAP" as any })).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("admin managing a partner's event", () => {
    it("lets an admin edit an event they don't own", async () => {
      await expect(service.update("e1", { userId: "admin", role: "ADMIN" }, { description: "Sửa bởi admin" })).resolves.toMatchObject({
        description: "Sửa bởi admin",
      });
    });

    it("still refuses another organizer", async () => {
      await expect(service.update("e1", { userId: "other-org", role: "ORGANIZER" }, { description: "x" })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe("multi-showtime events", () => {
    it("refuses editing the event dates directly — they come from the showtimes", async () => {
      event.showtimes = [{ id: "s1" }];
      await expect(service.update("e1", ORG, { startTime: new Date() })).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.update("e1", ORG, { description: "ok" })).resolves.toMatchObject({ description: "ok" });
    });
  });

  describe("approve (publish)", () => {
    it("lets an admin publish a draft directly once it has a visible ticket type", async () => {
      event.ticketTypes = [{ isHidden: false }];
      await expect(service.approve("e1")).resolves.toMatchObject({ status: "PUBLISHED" });
    });

    it("refuses to publish an event with nothing to sell", async () => {
      await expect(service.approve("e1")).rejects.toBeInstanceOf(BadRequestException);
      event.ticketTypes = [{ isHidden: true }];
      await expect(service.approve("e1")).rejects.toBeInstanceOf(BadRequestException);
    });

    it("refuses a seat-map event without a seat map", async () => {
      event.ticketMode = "SEATMAP";
      await expect(service.approve("e1")).rejects.toBeInstanceOf(BadRequestException);
    });

    it("refuses an event that is already published or canceled", async () => {
      event.ticketTypes = [{ isHidden: false }];
      for (const status of ["PUBLISHED", "CANCELED"]) {
        event.status = status;
        await expect(service.approve("e1")).rejects.toBeInstanceOf(BadRequestException);
      }
    });
  });
});
