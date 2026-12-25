import { ConflictException, ForbiddenException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { TicketStatus } from "../generated/prisma";
import { Role } from "../auth/role";
import { EventServiceClient } from "../event-client/event-service.client";
import { MetricsService } from "../metrics/metrics.service";
import { PrismaService } from "../prisma/prisma.service";
import { QrSignerService } from "../qr/qr-signer.service";
import { UserServiceClient } from "../user-client/user-service.client";
import { TicketsService } from "./tickets.service";

const config = (env: Record<string, string> = {}) =>
  ({ get: (k: string) => ({ TICKET_SIGNING_SECRET: "s", ...env })[k] }) as unknown as ConfigService;

describe("TicketsService.checkIn", () => {
  const signer = new QrSignerService(config());
  const organizer = { userId: "org-1", role: Role.ORGANIZER };
  let tickets: Record<string, any>;
  let prisma: any;
  let service: TicketsService;
  let activity: { record: jest.Mock };
  let accountNationalId: jest.Mock;
  let gateEvent: any;

  function issue(id: string, eventId = "e1", qrVersion = 1, nationalId: string | null = "012345678901") {
    const signed = signer.sign({ ticketId: id, eventId, orderItemId: `oi-${id}`, issuedAt: "2026-01-01T00:00:00Z", qrVersion, ...(nationalId ? { nationalId } : {}) });
    tickets[id] = { id, eventId, orderItemId: `oi-${id}`, userId: "u1", qrPayload: signed.qrPayload, qrSignature: signed.qrSignature, qrVersion, status: TicketStatus.ISSUED };
    return signed.qrPayload;
  }

  function build() {
    const eventClient = { getOrganizerId: jest.fn().mockResolvedValue("org-1"), getGateInfo: jest.fn(async () => gateEvent) } as unknown as EventServiceClient;
    const metrics = { checkinsTotal: { inc: jest.fn() }, checkinRejectedTotal: { inc: jest.fn() } } as unknown as MetricsService;
    activity = { record: jest.fn() };
    accountNationalId = jest.fn().mockResolvedValue(null);
    service = new TicketsService(prisma as PrismaService, activity as any, signer, eventClient, metrics, { findNationalId: accountNationalId, findProfile: jest.fn().mockResolvedValue({ fullName: "Nguyễn Văn A" }) } as unknown as UserServiceClient);
  }

  beforeEach(() => {
    const hour = 3_600_000;
    gateEvent = { id: "e1", title: "Đêm nhạc", startTime: new Date(Date.now() + hour).toISOString(), endTime: new Date(Date.now() + 4 * hour).toISOString(), venueName: "Nhà hát", status: "PUBLISHED", organizerId: "org-1", ticketTypes: [], showtimes: [] };
    tickets = {};
    prisma = {
      ticket: {
        findUnique: jest.fn(async ({ where }) => tickets[where.id] ?? null),
        findUniqueOrThrow: jest.fn(async ({ where }) => tickets[where.id]),
        // Emulates Postgres' conditional UPDATE: only matches rows still in the expected state.
        updateMany: jest.fn(async ({ where, data }) => {
          const t = tickets[where.id];
          if (!t || t.status !== where.status || t.qrVersion !== where.qrVersion) return { count: 0 };
          Object.assign(t, data);
          return { count: 1 };
        }),
      },
    };
    build();
  });

  it("admits a valid static code exactly once", async () => {
    const code = issue("t1");
    await expect(service.checkIn("e1", code, organizer)).resolves.toMatchObject({ status: TicketStatus.USED });
    await expect(service.checkIn("e1", code, organizer)).rejects.toBeInstanceOf(ConflictException);
  });

  it("logs every refused scan for the fraud trail", async () => {
    const code = issue("t1");
    await service.checkIn("e1", code, organizer);
    await expect(service.checkIn("e1", code, organizer)).rejects.toBeInstanceOf(ConflictException);
    expect(activity.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ticket.checkin_rejected", eventId: "e1", targetId: "t1", subjectUserId: "u1", metadata: { reason: "already_used" } }),
    );
  });

  it("lets only one of two simultaneous scans of the same screenshot through", async () => {
    const code = issue("t1");
    const results = await Promise.allSettled([service.checkIn("e1", code, organizer), service.checkIn("e1", code, organizer)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("returns the holder's CCCD so the gate can compare it with the ID card", async () => {
    const code = issue("t1");
    await expect(service.checkIn("e1", code, organizer)).resolves.toMatchObject({ nationalId: "012345678901" });
  });

  it("reads the CCCD from the holder's account when the QR carries none", async () => {
    accountNationalId.mockResolvedValue("098765432109");
    const code = issue("t1", "e1", 1, null);
    await expect(service.checkIn("e1", code, organizer)).resolves.toMatchObject({ status: TicketStatus.USED, nationalId: "098765432109" });
  });

  it("refuses a ticket when neither the QR nor the account has a CCCD", async () => {
    const code = issue("t1", "e1", 1, null);
    await expect(service.checkIn("e1", code, organizer)).rejects.toThrow("CCCD");
    expect(tickets.t1.status).toBe(TicketStatus.ISSUED);
  });

  it("looks a scan up — account, CCCD and check-in history come back, and the ticket is not used", async () => {
    const code = issue("t1");
    prisma.ticket.findMany = jest.fn().mockResolvedValue([]);
    await expect(service.previewCheckIn("e1", code, organizer)).resolves.toMatchObject({ ticketId: "t1", nationalId: "012345678901", account: { fullName: "Nguyễn Văn A" }, history: [] });
    expect(tickets.t1.status).toBe(TicketStatus.ISSUED);
  });

  it("still looks up an already used ticket, showing its check-in in the history", async () => {
    const code = issue("t1");
    await service.checkIn("e1", code, organizer);
    const checkedInAt = new Date();
    prisma.ticket.findMany = jest.fn().mockResolvedValue([{ id: "t1", eventId: "e1", checkedInAt }]);
    await expect(service.previewCheckIn("e1", code, organizer)).resolves.toMatchObject({ history: [{ ticketId: "t1", eventId: "e1", checkedInAt }] });
    // An organizer only sees the scanned event's check-ins.
    expect(prisma.ticket.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ userId: "u1", eventId: "e1" }) }));
  });

  it("refuses a ticket of another event", async () => {
    const code = issue("t1", "other-event");
    await expect(service.checkIn("e1", code, organizer)).rejects.toThrow("không thuộc sự kiện");
  });

  it("refuses a code that is not the ticket's stored QR", async () => {
    const oldCode = issue("t1");
    issue("t1", "e1", 2); // the stored QR was replaced (version 2)
    await expect(service.checkIn("e1", oldCode, organizer)).rejects.toThrow("thay thế");
  });

  it("refuses a ticket locked by a pending refund", async () => {
    const code = issue("t1");
    tickets.t1.status = TicketStatus.REFUND_PENDING;
    await expect(service.checkIn("e1", code, organizer)).rejects.toThrow("chờ hoàn");
  });

  it("refuses an organizer scanning for an event they don't own", async () => {
    const code = issue("t1");
    await expect(service.checkIn("e1", code, { userId: "someone-else", role: Role.ORGANIZER })).rejects.toBeInstanceOf(ForbiddenException);
  });

  describe("scan (no event picked: the event comes from the QR)", () => {
    const checker = { userId: "gate-1", role: Role.CHECKER };
    const hour = 3_600_000;
    beforeEach(() => {
      prisma.ticket.findMany = jest.fn(async () => []);
    });

    it("looks up then checks in a ticket of an event that is on, returning that event", async () => {
      const code = issue("t1");
      await expect(service.scan(code, checker, false)).resolves.toMatchObject({ ticketId: "t1", status: TicketStatus.ISSUED, checkedInAt: null, event: { id: "e1", title: "Đêm nhạc" } });
      expect(tickets.t1.status).toBe(TicketStatus.ISSUED);
      await expect(service.scan(code, checker, true)).resolves.toMatchObject({ status: TicketStatus.USED, event: { id: "e1" } });
      await expect(service.scan(code, checker, true)).rejects.toBeInstanceOf(ConflictException);
    });

    it("opens the gate 12 hours before the start and closes it at the end", async () => {
      const code = issue("t1");
      gateEvent.startTime = new Date(Date.now() + 13 * hour).toISOString();
      gateEvent.endTime = new Date(Date.now() + 16 * hour).toISOString();
      await expect(service.scan(code, checker, true)).rejects.toThrow('"Đêm nhạc" — chưa đến giờ soát vé');
      gateEvent.startTime = new Date(Date.now() + 11 * hour).toISOString();
      await expect(service.scan(code, checker, false)).resolves.toMatchObject({ ticketId: "t1" });
      gateEvent.startTime = new Date(Date.now() - 5 * hour).toISOString();
      gateEvent.endTime = new Date(Date.now() - hour).toISOString();
      await expect(service.scan(code, checker, true)).rejects.toThrow("đã kết thúc");
      expect(tickets.t1.status).toBe(TicketStatus.ISSUED);
    });

    it("admits a multi-date ticket only at its own showtime", async () => {
      // A 3-day festival on now; the ticket's tier sells day 2 (tomorrow).
      gateEvent.startTime = new Date(Date.now() - hour).toISOString();
      gateEvent.endTime = new Date(Date.now() + 60 * hour).toISOString();
      gateEvent.showtimes = [
        { id: "day1", startTime: new Date(Date.now() - hour).toISOString(), endTime: new Date(Date.now() + 3 * hour).toISOString() },
        { id: "day2", startTime: new Date(Date.now() + 23 * hour).toISOString(), endTime: new Date(Date.now() + 27 * hour).toISOString() },
      ];
      gateEvent.ticketTypes = [{ id: "ga-day1", showtimeId: "day1" }, { id: "ga-day2", showtimeId: "day2" }];
      const day2 = issue("t2");
      tickets.t2.ticketTypeId = "ga-day2";
      await expect(service.scan(day2, checker, true)).rejects.toThrow("chưa đến giờ soát vé suất này");
      await expect(service.checkIn("e1", day2, organizer)).rejects.toThrow("chưa đến giờ soát vé suất này");
      expect(tickets.t2.status).toBe(TicketStatus.ISSUED);

      const day1 = issue("t1");
      tickets.t1.ticketTypeId = "ga-day1";
      await expect(service.scan(day1, checker, true)).resolves.toMatchObject({ status: TicketStatus.USED });
    });

    it("refuses a forged code and an organizer scanning someone else's event", async () => {
      await expect(service.scan("TBX2.forged.code.x", checker, false)).rejects.toThrow("không hợp lệ");
      const code = issue("t1");
      await expect(service.scan(code, { userId: "someone-else", role: Role.ORGANIZER }, true)).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
