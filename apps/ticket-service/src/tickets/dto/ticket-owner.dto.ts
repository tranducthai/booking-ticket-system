import { IsString } from "class-validator";

/** The user acting on their own ticket (booking-service passes the caller through). */
export class TicketOwnerDto {
  @IsString()
  userId!: string;
}
