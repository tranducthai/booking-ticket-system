import { Controller, Get, Param } from "@nestjs/common";
import { OrganizersService } from "./organizers.service";

/** Public: the events half of the buyers' organizer page (the profile comes from user-service GET /organizers/:id). */
@Controller("organizers")
export class OrganizersController {
  constructor(private readonly organizers: OrganizersService) {}

  @Get(":id/events")
  events(@Param("id") id: string) {
    return this.organizers.events(id);
  }
}
