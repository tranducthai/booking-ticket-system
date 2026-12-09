import { Transform, Type } from "class-transformer";
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, Validate, ValidateIf } from "class-validator";
import { BirthDateConstraint } from "../../auth/dto/register.dto";
import { BIRTH_DATE_MESSAGE, normalizePhone, normalizeText, PASSWORD, PASSWORD_MESSAGE, PERSON_NAME, PERSON_NAME_MESSAGE, VN_PHONE, VN_PHONE_MESSAGE } from "../../common/validators";

/**
 * An admin creates a buyer or another admin directly and hands over the password. (Gate staff: CreateCheckerDto;
 * organizers are invited by email — they set their own password.)
 */
export class CreateAccountDto {
  @IsIn(["CUSTOMER", "ADMIN"], { message: "Loại tài khoản không hợp lệ" })
  role!: "CUSTOMER" | "ADMIN";

  @Transform(normalizeText)
  @IsEmail({}, { message: "Email không đúng định dạng" })
  @MaxLength(254)
  email!: string;

  @Transform(normalizeText)
  @IsString()
  @Length(2, 100, { message: "Họ tên từ 2 đến 100 ký tự" })
  @Matches(PERSON_NAME, { message: PERSON_NAME_MESSAGE })
  fullName!: string;

  @IsString()
  @Matches(PASSWORD, { message: PASSWORD_MESSAGE })
  password!: string;

  @IsOptional()
  @Transform(normalizePhone)
  @Matches(VN_PHONE, { message: VN_PHONE_MESSAGE })
  phone?: string;

  /** Số CCCD — a buyer needs it to hold tickets (it is printed in the ticket QR), so it is required for one. */
  @ValidateIf((o: CreateAccountDto) => o.role === "CUSTOMER")
  @Transform(({ value }) => (typeof value === "string" ? value.replace(/\s+/g, "") : value))
  @Matches(/^\d{12}$/, { message: "Số CCCD gồm đúng 12 chữ số" })
  nationalId?: string;

  /** "YYYY-MM-DD" — required for a buyer. */
  @ValidateIf((o: CreateAccountDto) => o.role === "CUSTOMER")
  @Type(() => Date)
  @Validate(BirthDateConstraint, { message: BIRTH_DATE_MESSAGE })
  dateOfBirth?: Date;
}
