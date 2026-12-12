import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { Prisma } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { ENCRYPTED_PREFIX } from "./pii-cipher";

const BATCH = 200;
const notEncrypted = { not: { startsWith: ENCRYPTED_PREFIX } };

/**
 * Encrypts the personal data written before encryption existed (migration
 * 20261212090000): every row whose phone / CCCD / date of birth is still
 * plaintext is rewritten through the extended client, which encrypts it and
 * fills User.phoneHash.
 *
 * Runs in onApplicationBootstrap — Nest finishes it before app.listen(), so
 * no request is served while phone uniqueness still depends on rows without
 * a phoneHash. Idempotent: an encrypted value no longer matches the filter,
 * so later starts find nothing to do. Several replicas starting together just
 * encrypt the same rows twice, which is harmless.
 */
@Injectable()
export class PiiBackfillService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PiiBackfillService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    const users = await this.backfillUsers();
    const signups = await this.backfillSignupRequests();
    const invites = await this.backfillPartnerInvites();
    if (users + signups + invites > 0) {
      this.logger.log(`Encrypted personal data at rest: ${users} users, ${signups} sign-up requests, ${invites} partner invites`);
    }
  }

  private async backfillUsers(): Promise<number> {
    let done = 0;
    const skipped = new Set<string>();
    for (;;) {
      const rows = await this.prisma.user.findMany({
        where: {
          id: { notIn: [...skipped] },
          OR: [{ phone: notEncrypted }, { nationalId: notEncrypted }, { dateOfBirth: notEncrypted }],
        },
        select: { id: true, phone: true, nationalId: true, dateOfBirth: true },
        take: BATCH,
      });
      if (rows.length === 0) return done;
      for (const row of rows) {
        try {
          await this.prisma.user.update({
            where: { id: row.id },
            data: { phone: row.phone, nationalId: row.nationalId, dateOfBirth: row.dateOfBirth },
          });
          done++;
        } catch (err) {
          // Two accounts whose numbers only differed in spelling ("+84…" vs "0…") now collide on phoneHash.
          // Leave that row as it is (still plaintext) for an admin to sort out, and carry on with the rest.
          skipped.add(row.id);
          const reason = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" ? "phone number already used by another account" : (err as Error).message;
          this.logger.error(`Could not encrypt personal data of user ${row.id}: ${reason}`);
        }
      }
    }
  }

  private async backfillSignupRequests(): Promise<number> {
    let done = 0;
    for (;;) {
      const rows = await this.prisma.signupRequest.findMany({
        where: { OR: [{ phone: notEncrypted }, { nationalId: notEncrypted }, { dateOfBirth: notEncrypted }] },
        select: { id: true, phone: true, nationalId: true, dateOfBirth: true },
        take: BATCH,
      });
      if (rows.length === 0) return done;
      for (const row of rows) {
        await this.prisma.signupRequest.update({ where: { id: row.id }, data: { phone: row.phone, nationalId: row.nationalId, dateOfBirth: row.dateOfBirth } });
        done++;
      }
    }
  }

  private async backfillPartnerInvites(): Promise<number> {
    let done = 0;
    for (;;) {
      const rows = await this.prisma.partnerInvite.findMany({ where: { phone: notEncrypted }, select: { id: true, phone: true }, take: BATCH });
      if (rows.length === 0) return done;
      for (const row of rows) {
        await this.prisma.partnerInvite.update({ where: { id: row.id }, data: { phone: row.phone } });
        done++;
      }
    }
  }
}
