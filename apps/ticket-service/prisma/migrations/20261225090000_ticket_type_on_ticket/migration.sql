-- The tier a ticket was bought in, so a multi-date event's gate admits it only at its own showtime.
ALTER TABLE "Ticket" ADD COLUMN "ticketTypeId" TEXT;
