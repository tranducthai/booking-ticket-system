import { IsOptional, IsString, Length } from "class-validator";

export class OAuthExchangeDto {
  /** 64-hex one-time code from the /oauth/callback?code= redirect. */
  @IsString()
  @Length(64, 64)
  code!: string;

  /** Mobile app only: the secret behind the challenge the sign-in was started with (OAuthController.googleAppRedirect). */
  @IsOptional()
  @IsString()
  @Length(43, 128)
  verifier?: string;
}
