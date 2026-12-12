import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { JwtPayload } from "../auth/interfaces/jwt-payload.interface";
import { AccountDeletionService } from "./account-deletion.service";
import { ConfirmAccountRestoreDto, RequestAccountRestoreDto } from "./dto/account-restore.dto";

@Controller()
export class AccountDeletionController {
  constructor(private readonly deletion: AccountDeletionService) {}

  /** Signed in: schedule the account for deletion in 30 days and sign out everywhere. Buyer accounts only. */
  @Post("users/me/deletion")
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  requestDeletion(@CurrentUser() user: JwtPayload) {
    return this.deletion.request(user.sub);
  }

  /** Public (the owner can't sign in while it waits): emails a restore link. Always 200 { ok: true }. */
  @Post("auth/account-restore")
  @HttpCode(HttpStatus.OK)
  requestRestore(@Body() dto: RequestAccountRestoreDto) {
    return this.deletion.requestRestore(dto.email);
  }

  /** From the emailed link: cancels the deletion. Does not sign in — the owner logs in next. */
  @Post("auth/account-restore/confirm")
  @HttpCode(HttpStatus.OK)
  confirmRestore(@Body() dto: ConfirmAccountRestoreDto) {
    return this.deletion.confirmRestore(dto.token);
  }
}
