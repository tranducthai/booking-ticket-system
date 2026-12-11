import { Transform, Type } from "class-transformer";
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, Validate } from "class-validator";
import { BIRTH_DATE_MESSAGE, normalizePhone, normalizeText, PASSWORD, PASSWORD_MESSAGE, PERSON_NAME, PERSON_NAME_MESSAGE, VN_PHONE, VN_PHONE_MESSAGE } from "../../common/validators";
import { BirthDateConstraint } from "./register.dto";

/** POST /auth/register/start — step 1: just the email to verify (and which kind of account). */
export class StartSignupDto {
  @Transform(normalizeText)
  @IsEmail({}, { message: "Email không đúng định dạng" })
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsIn(["CUSTOMER", "ORGANIZER"], { message: "Loại tài khoản không hợp lệ" })
  accountType?: "CUSTOMER" | "ORGANIZER";
}

/**
 * POST /auth/register/complete — step 2, from the emailed link. Email and
 * account type come from the link, not the body. Số CCCD + ngày sinh are
 * required for a buyer account; SignupService.complete enforces that, since
 * the account type isn't known here.
 */
export class CompleteSignupDto {
  @IsString()
  @Matches(/^[0-9a-f]{64}$/i, { message: "Liên kết xác minh không hợp lệ" })
  token!: string;

  @IsString()
  @Matches(PASSWORD, { message: PASSWORD_MESSAGE })
  password!: string;

  @Transform(normalizeText)
  @IsString()
  @Length(2, 100, { message: "Họ tên từ 2 đến 100 ký tự" })
  @Matches(PERSON_NAME, { message: PERSON_NAME_MESSAGE })
  fullName!: string;

  @IsOptional()
  @Transform(normalizePhone)
  @Matches(VN_PHONE, { message: VN_PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.replace(/\s+/g, "") : value))
  @Matches(/^\d{12}$/, { message: "Số CCCD gồm đúng 12 chữ số" })
  nationalId?: string;

  @IsOptional()
  @Type(() => Date)
  @Validate(BirthDateConstraint, { message: BIRTH_DATE_MESSAGE })
  dateOfBirth?: Date;
}
