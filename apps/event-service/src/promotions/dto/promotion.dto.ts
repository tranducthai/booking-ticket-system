import { Transform, Type } from "class-transformer";
import { IsBoolean, IsDate, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from "class-validator";
import { IsAfter, trimString } from "../../common/validators";
import { DiscountType } from "../../generated/prisma";

/** Empty string from a cleared form field = no bound / whole event. */
const emptyToNull = ({ value }: { value: unknown }) => (value === "" ? null : value);

export class CreatePromotionDto {
  @IsUUID("all", { message: "Sự kiện không hợp lệ" })
  eventId!: string;

  /** One tier of a GENERAL event (or a standing zone's tier). Leave empty for the whole event. */
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID("all", { message: "Hạng vé không hợp lệ" })
  ticketTypeId?: string | null;

  /** One zone of a SEATMAP event. Leave empty for the whole event. */
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID("all", { message: "Khu vực không hợp lệ" })
  seatZoneId?: string | null;

  @Transform(trimString)
  @IsString()
  @Length(2, 80, { message: "Tên khuyến mãi từ 2 đến 80 ký tự" })
  name!: string;

  @IsEnum(DiscountType, { message: "Loại giảm giá không hợp lệ" })
  discountType!: DiscountType;

  /** PERCENT: 1–100. FIXED: đồng off each ticket. Checked per type in PromotionsService. */
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 }, { message: "Mức giảm phải là số nguyên" })
  @Min(1, { message: "Mức giảm phải lớn hơn 0" })
  value!: number;

  @IsOptional()
  @Transform(emptyToNull)
  @Type(() => Date)
  @IsDate({ message: "Thời gian bắt đầu không hợp lệ" })
  startsAt?: Date | null;

  @IsOptional()
  @Transform(emptyToNull)
  @Type(() => Date)
  @IsDate({ message: "Thời gian kết thúc không hợp lệ" })
  @IsAfter("startsAt", "Thời gian kết thúc phải sau thời gian bắt đầu")
  endsAt?: Date | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/** The event can't move; everything else can be edited (send the full target pair when changing it). */
export class UpdatePromotionDto {
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID("all", { message: "Hạng vé không hợp lệ" })
  ticketTypeId?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID("all", { message: "Khu vực không hợp lệ" })
  seatZoneId?: string | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(2, 80, { message: "Tên khuyến mãi từ 2 đến 80 ký tự" })
  name?: string;

  @IsOptional()
  @IsEnum(DiscountType, { message: "Loại giảm giá không hợp lệ" })
  discountType?: DiscountType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 }, { message: "Mức giảm phải là số nguyên" })
  @Min(1, { message: "Mức giảm phải lớn hơn 0" })
  value?: number;

  @IsOptional()
  @Transform(emptyToNull)
  @Type(() => Date)
  @IsDate({ message: "Thời gian bắt đầu không hợp lệ" })
  startsAt?: Date | null;

  @IsOptional()
  @Transform(emptyToNull)
  @Type(() => Date)
  @IsDate({ message: "Thời gian kết thúc không hợp lệ" })
  endsAt?: Date | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListPromotionsDto {
  @IsOptional()
  @IsUUID("all")
  eventId?: string;
}
