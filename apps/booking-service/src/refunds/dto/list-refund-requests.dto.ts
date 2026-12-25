import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from "class-validator";
import { RefundRequestStatus } from "../../generated/prisma";

export class ListRefundRequestsDto {
  @IsOptional()
  @IsIn(Object.values(RefundRequestStatus))
  status?: RefundRequestStatus;

  /** One buyer's requests (admin console's user page) — every status unless `status` is given. */
  @IsOptional()
  @IsUUID()
  userId?: string;

  /** Request code ("HT-1A2B3C4D"), account holder's name or ticket. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;
}
