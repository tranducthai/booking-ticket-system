import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { SessionsModule } from "../sessions/sessions.module";
import { AccountDeletionController } from "./account-deletion.controller";
import { AccountDeletionService } from "./account-deletion.service";
import { AccountDeletionSweeper } from "./account-deletion.sweeper";

@Module({
  imports: [ScheduleModule.forRoot(), SessionsModule],
  controllers: [AccountDeletionController],
  providers: [AccountDeletionService, AccountDeletionSweeper],
})
export class AccountDeletionModule {}
