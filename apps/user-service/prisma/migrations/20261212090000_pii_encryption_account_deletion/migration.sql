-- PII encryption at rest + "xóa tài khoản" after 30 days.
--
-- Encryption happens in the application (the key never reaches the database):
-- this migration only reshapes the columns. Existing plaintext values are
-- encrypted by user-service's PiiBackfillService on its next start, before it
-- serves any request (src/crypto/pii-backfill.service.ts).

-- phone: uniqueness moves to the HMAC blind index — an encrypted value is different every time it's written.
DROP INDEX "User_phone_key";
ALTER TABLE "User" ADD COLUMN "phoneHash" TEXT;
CREATE UNIQUE INDEX "User_phoneHash_key" ON "User"("phoneHash");

-- dateOfBirth: DATE -> TEXT ("YYYY-MM-DD" until the backfill encrypts it).
ALTER TABLE "User" ALTER COLUMN "dateOfBirth" TYPE TEXT USING to_char("dateOfBirth", 'YYYY-MM-DD');
ALTER TABLE "SignupRequest" ALTER COLUMN "dateOfBirth" TYPE TEXT USING to_char("dateOfBirth", 'YYYY-MM-DD');

-- Account deletion.
ALTER TABLE "User" ADD COLUMN "deletionRequestedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "deletionScheduledFor" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE INDEX "User_deletionScheduledFor_idx" ON "User"("deletionScheduledFor");

CREATE TABLE "AccountRestoreToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountRestoreToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountRestoreToken_tokenHash_key" ON "AccountRestoreToken"("tokenHash");
CREATE INDEX "AccountRestoreToken_userId_createdAt_idx" ON "AccountRestoreToken"("userId", "createdAt");
ALTER TABLE "AccountRestoreToken" ADD CONSTRAINT "AccountRestoreToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
