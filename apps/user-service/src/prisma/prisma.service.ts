import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PiiCipher } from "../crypto/pii-cipher";
import { piiExtension } from "../crypto/pii.prisma-extension";
import { PrismaClient } from "../generated/prisma";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(cipher: PiiCipher) {
    // searchName is kept by a database trigger for the organizer search only — never part of a response.
    super({ omit: { user: { searchName: true } } });
    // Returning from a constructor replaces `this`: what Nest injects everywhere is the
    // extended client — same API, with phone / CCCD / date of birth encrypted on write and
    // decrypted on read (crypto/pii.prisma-extension.ts). The extension's proxy still
    // resolves this class's own methods (the lifecycle hooks below), so they keep running.
    return this.$extends(piiExtension(cipher)) as unknown as PrismaService;
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
