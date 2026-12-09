import { Transform } from "class-transformer";
import { IsEmail, IsString, Length, MaxLength } from "class-validator";

export class ConfirmEmailChangeDto {
  /** The raw token from the emailed link (64 hex chars). */
  @IsString()
  @Length(64, 64)
  token!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: "Email không đúng định dạng" })
  @MaxLength(254)
  newEmail!: string;
}
