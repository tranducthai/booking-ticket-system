import { IsString, MaxLength, MinLength } from "class-validator";

export class RejectRefundRequestDto {
  @IsString()
  @MinLength(5, { message: "Lý do từ chối cần ít nhất 5 ký tự" })
  @MaxLength(1000)
  reason!: string;
}
