import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { AccountDeletionService } from "./account-deletion.service";

/** Erases accounts whose 30-day deletion grace period is over — see AccountDeletionService.sweep(). */
@Injectable()
export class AccountDeletionSweeper {
  private readonly logger = new Logger(AccountDeletionSweeper.name);
  private running = false;

  constructor(private readonly deletion: AccountDeletionService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async run(): Promise<void> {
    if (this.running) return; // a slow run is still going — don't stack another on top
    this.running = true;
    try {
      const erased = await this.deletion.sweep();
      if (erased > 0) this.logger.log(`Erased the personal data of ${erased} account(s) past their deletion date`);
    } catch (err) {
      this.logger.error(`Account deletion sweep failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
