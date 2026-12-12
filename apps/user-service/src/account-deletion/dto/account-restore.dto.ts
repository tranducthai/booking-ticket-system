import { Transform } from "class-transformer";
import { IsEmail, IsString, Length } from "class-validator";
import { normalizeText } from "../../common/validators";

export class RequestAccountRestoreDto {
  @Transform(normalizeText)
  @IsEmail({}, { message: "Email không đúng định dạng" })
  email!: string;
}

export class ConfirmAccountRestoreDto {
  /** The raw token from the emailed link (64 hex chars). */
  @IsString()
  @Length(64, 64)
  token!: string;
}
