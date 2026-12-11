-- "Đăng ký" collects the whole form first, then the emailed link confirms it
-- and creates the account. The pending form waits on SignupRequest.
ALTER TABLE "SignupRequest" ADD COLUMN "fullName" TEXT;
ALTER TABLE "SignupRequest" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "SignupRequest" ADD COLUMN "phone" TEXT;
ALTER TABLE "SignupRequest" ADD COLUMN "nationalId" TEXT;
ALTER TABLE "SignupRequest" ADD COLUMN "dateOfBirth" DATE;
