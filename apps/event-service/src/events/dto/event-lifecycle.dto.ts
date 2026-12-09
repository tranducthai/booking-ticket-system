import { Type } from "class-transformer";
import { IsDate, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { IsAfter, IsFuture } from "../../common/validators";

/** Organizer asks admin to cancel their event. */
export class RequestCancelEventDto {
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  reason!: string;
}

/** Admin cancels directly, or approves a pending request (reason defaults to the organizer's). */
export class CancelEventDto {
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  reason?: string;
}

export class RejectCancelRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}

/** Moves the event; every ticket holder is notified. */
export class PostponeEventDto {
  @Type(() => Date)
  @IsDate()
  @IsFuture("Ngày diễn mới phải sau thời điểm hiện tại")
  startTime!: Date;

  @Type(() => Date)
  @IsDate()
  @IsAfter("startTime", "Thời gian kết thúc phải sau thời gian bắt đầu")
  endTime!: Date;
}
