-- "Đổi email" now starts from the current inbox: the token is emailed first and the new address is typed afterwards.
ALTER TABLE "EmailChangeToken" ALTER COLUMN "newEmail" DROP NOT NULL;
