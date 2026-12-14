import { Transform, Type } from "class-transformer";
import { IsArray, IsBoolean, IsDate, IsEnum, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from "class-validator";
import { IsAfter, IsFuture, trimString } from "../../common/validators";
import { TicketMode } from "../../generated/prisma";

export class UpdateEventDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(5, 100, { message: "Tên sự kiện từ 5 đến 100 ký tự" })
  title?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  /** Rich-text HTML from the web editor — sanitized server-side before it's stored (common/rich-text-sanitizer.ts). */
  @IsOptional()
  @IsString()
  @MaxLength(100_000)
  description?: string;

  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @IsOptional()
  @IsString()
  posterUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  galleryUrls?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: "Giới hạn tối đa 100 vé mỗi tài khoản" })
  maxTicketsPerAccount?: number;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(2, 120, { message: "Tên địa điểm từ 2 đến 120 ký tự" })
  venueName?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(2, 255, { message: "Địa chỉ từ 2 đến 255 ký tự" })
  venueAddress?: string;

  /** Event-creation wizard address — see schema.prisma Event.isOnline/province/ward/streetAddress. */
  @IsOptional()
  @IsBoolean()
  isOnline?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  province?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  ward?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  streetAddress?: string;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  @IsFuture("Thời gian bắt đầu phải sau thời điểm hiện tại")
  startTime?: Date;

  /** Compared with startTime here when both are sent; against the stored start in events.service.ts update(). */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  @IsAfter("startTime", "Thời gian kết thúc phải sau thời gian bắt đầu")
  endTime?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  salesStartTime?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  @IsAfter("salesStartTime", "Thời gian đóng bán phải sau thời gian mở bán")
  salesEndTime?: Date;

  /** Opt in to artist membership-card perks (presale + discount) — schema.prisma Event.memberBenefits. */
  @IsOptional()
  @IsBoolean()
  memberBenefits?: boolean;

  /** "Ban tổ chức" section of the event page — see schema.prisma Event.organizerName. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  organizerName?: string;

  @IsOptional()
  @IsString()
  organizerLogoUrl?: string;

  /** Image URL of the venue's ticket-zone map, shown above the ticket tiers. */
  @IsOptional()
  @IsString()
  zoneMapUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  organizerDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  terms?: string;

  /** null clears it (all ages). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(99)
  minAge?: number | null;

  /**
   * Switching discards the old mode's setup (ticket types, showtimes, seat map) — allowed only
   * before the event is published and while nothing has been held or sold (EventsService.update).
   */
  @IsOptional()
  @IsEnum(TicketMode, { message: "Hình thức bán vé không hợp lệ" })
  ticketMode?: TicketMode;
}
