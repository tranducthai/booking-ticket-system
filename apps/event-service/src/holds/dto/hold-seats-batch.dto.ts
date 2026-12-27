import { Type } from "class-transformer";
import { ArrayMinSize, IsUUID } from "class-validator";

export class HoldSeatsBatchDto {
  @IsUUID()
  orderId!: string;

  @IsUUID()
  userId!: string;

  /** The event the order is for — every seat must belong to it, or a seat of another event could be sold as a ticket to this one. */
  @IsUUID()
  eventId!: string;

  @ArrayMinSize(1)
  @Type(() => String)
  seatIds!: string[];
}
