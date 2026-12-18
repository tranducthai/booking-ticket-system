import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";

/** The reasons the buyer picks from (apps/web RefundRequestDialog) — stored as written. */
export const REFUND_REASONS = ["Bận việc đột xuất", "Mua nhầm vé / khu vực", "Sự kiện thay đổi lịch hoặc nghệ sĩ", "Lý do khác"] as const;

export class CreateRefundRequestDto {
  @IsIn(REFUND_REASONS)
  reason!: (typeof REFUND_REASONS)[number];

  /** Required with "Lý do khác". */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reasonNote?: string;

  /** VietQR short name of the bank, e.g. "VCB". */
  @Matches(/^[A-Za-z0-9]{2,20}$/, { message: "Ngân hàng không hợp lệ" })
  bankCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  bankName!: string;

  /** Digits only (spaces are stripped before the check by the client and again here). */
  @Matches(/^[0-9 ]{6,24}$/, { message: "Số tài khoản chỉ gồm chữ số (6–20 số)" })
  accountNumber!: string;

  @IsString()
  @MinLength(2, { message: "Vui lòng nhập tên chủ tài khoản" })
  @MaxLength(100)
  accountName!: string;
}
