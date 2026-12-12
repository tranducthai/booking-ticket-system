import { Global, Logger, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PiiBackfillService } from "../crypto/pii-backfill.service";
import { PiiCipher } from "../crypto/pii-cipher";
import { PrismaService } from "./prisma.service";

@Global()
@Module({
  providers: [
    {
      provide: PiiCipher,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        PiiCipher.fromEnv(config.get<string>("PII_ENCRYPTION_KEY"), process.env.NODE_ENV === "production", (msg) => new Logger("PiiCipher").warn(msg)),
    },
    PrismaService,
    PiiBackfillService,
  ],
  exports: [PrismaService, PiiCipher],
})
export class PrismaModule {}
