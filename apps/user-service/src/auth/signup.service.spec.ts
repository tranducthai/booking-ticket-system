import { BadRequestException, ConflictException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { createHash } from "crypto";
import { PiiCipher } from "../crypto/pii-cipher";
import { AuthService } from "./auth.service";
import { SignupService } from "./signup.service";

const TOKEN = "a".repeat(64);
const TOKEN_HASH = createHash("sha256").update(TOKEN).digest("hex");

const FORM = {
  email: "an@test.com",
  password: "MatKhauDai123",
  fullName: "Nguyễn Văn An",
  phone: "0901234567",
  nationalId: "001099012345",
  dateOfBirth: new Date("1999-04-30"),
  accountType: "CUSTOMER" as const,
};

describe("SignupService", () => {
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock };
    signupRequest: { findFirst: jest.Mock; findUnique: jest.Mock; create: jest.Mock; update: jest.Mock; updateMany: jest.Mock; deleteMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let rabbit: { publish: jest.Mock };
  let service: SignupService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn() },
      signupRequest: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        create: jest.fn((args) => args),
        update: jest.fn(),
        updateMany: jest.fn((args) => args),
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    rabbit = { publish: jest.fn().mockResolvedValue(undefined) };
    const config = { get: (key: string) => ({ FRONTEND_URL: "https://ve.example", ORGANIZATION_URL: "https://btc.example" })[key] };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const auth = new AuthService(prisma as any, { start: jest.fn() } as any, { record: jest.fn() } as any, new PiiCipher("test-key"));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new SignupService(prisma as any, rabbit as any, config as any, auth);
  });

  describe("start", () => {
    it("parks the whole form with a hashed password and emails a /register/verify link — no user yet", async () => {
      await service.start(FORM);

      expect(prisma.user.create).not.toHaveBeenCalled();
      const created = prisma.signupRequest.create.mock.calls[0][0].data;
      expect(created).toMatchObject({ email: FORM.email, fullName: FORM.fullName, phone: FORM.phone, nationalId: FORM.nationalId, accountType: "CUSTOMER" });
      expect(created.passwordHash).not.toBe(FORM.password);
      expect(await bcrypt.compare(FORM.password, created.passwordHash)).toBe(true);

      const [, , payload] = rabbit.publish.mock.calls[0];
      expect(payload.verifyUrl).toMatch(/^https:\/\/ve\.example\/register\/verify\?token=[0-9a-f]{64}$/);
      expect(payload.fullName).toBe(FORM.fullName);
      // only the hash of the emailed token is stored
      const token = payload.verifyUrl.split("token=")[1];
      expect(created.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
    });

    it("sends an organizer's link to the organizers' site", async () => {
      await service.start({ ...FORM, accountType: "ORGANIZER", nationalId: undefined, dateOfBirth: undefined });
      expect(rabbit.publish.mock.calls[0][2].verifyUrl).toMatch(/^https:\/\/btc\.example\/register\/verify\?token=/);
    });

    it("refuses an email that already has an account, before storing or emailing anything", async () => {
      prisma.user.findUnique.mockResolvedValueOnce({ id: "u1" });
      await expect(service.start(FORM)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.signupRequest.create).not.toHaveBeenCalled();
      expect(rabbit.publish).not.toHaveBeenCalled();
    });

    it("within the resend cooldown, updates the pending request with the corrected form instead of emailing again", async () => {
      prisma.signupRequest.findFirst.mockResolvedValue({ id: "req1" });
      await service.start({ ...FORM, fullName: "Nguyễn Văn Ân" });
      expect(prisma.signupRequest.update).toHaveBeenCalledWith({ where: { id: "req1" }, data: expect.objectContaining({ fullName: "Nguyễn Văn Ân" }) });
      expect(rabbit.publish).not.toHaveBeenCalled();
    });
  });

  describe("confirm", () => {
    const pending = (over: Record<string, unknown> = {}) => ({
      id: "req1",
      email: FORM.email,
      accountType: "CUSTOMER",
      tokenHash: TOKEN_HASH,
      fullName: FORM.fullName,
      passwordHash: "$2b$10$hash",
      phone: FORM.phone,
      nationalId: FORM.nationalId,
      dateOfBirth: FORM.dateOfBirth,
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
      ...over,
    });

    it("creates the verified account from the parked form, without signing in, and wipes the parked profile", async () => {
      prisma.signupRequest.findUnique.mockResolvedValue(pending());
      prisma.signupRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.create.mockResolvedValue({ id: "u1", email: FORM.email, role: "CUSTOMER" });

      const result = await service.confirm(TOKEN);

      expect(result).toEqual({ email: FORM.email, accountType: "CUSTOMER", alreadyConfirmed: false });
      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ email: FORM.email, passwordHash: "$2b$10$hash", fullName: FORM.fullName, nationalId: FORM.nationalId, phone: FORM.phone });
      expect(data.emailVerifiedAt).toBeInstanceOf(Date);
      expect(prisma.signupRequest.update).toHaveBeenCalledWith({
        where: { id: "req1" },
        data: { fullName: null, passwordHash: null, phone: null, nationalId: null, dateOfBirth: null },
      });
    });

    it("says 'already confirmed' when the link is opened again after the account exists", async () => {
      prisma.signupRequest.findUnique.mockResolvedValue(pending({ usedAt: new Date(), passwordHash: null }));
      prisma.user.findUnique.mockResolvedValue({ emailVerifiedAt: new Date() });
      await expect(service.confirm(TOKEN)).resolves.toMatchObject({ alreadyConfirmed: true });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("refuses an expired link", async () => {
      prisma.signupRequest.findUnique.mockResolvedValue(pending({ expiresAt: new Date(Date.now() - 1) }));
      await expect(service.confirm(TOKEN)).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("refuses a link from the old email-first sign-up (no form parked)", async () => {
      prisma.signupRequest.findUnique.mockResolvedValue(pending({ fullName: null, passwordHash: null }));
      await expect(service.confirm(TOKEN)).rejects.toThrow("cách đăng ký cũ");
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("gives the request back if the phone was taken in the meantime", async () => {
      prisma.signupRequest.findUnique.mockResolvedValue(pending());
      prisma.signupRequest.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "someone-else" });

      await expect(service.confirm(TOKEN)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.signupRequest.update).toHaveBeenCalledWith({ where: { id: "req1" }, data: { usedAt: null } });
    });
  });
});
