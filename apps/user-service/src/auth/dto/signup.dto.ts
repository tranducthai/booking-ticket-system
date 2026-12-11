import { IsString, Matches } from "class-validator";

/** POST /auth/register/verify — the token from the emailed confirmation link. */
export class VerifySignupDto {
  @IsString()
  @Matches(/^[0-9a-f]{64}$/i, { message: "Liên kết xác nhận không hợp lệ" })
  token!: string;
}
