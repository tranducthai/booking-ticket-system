import { Controller, Get, Param } from "@nestjs/common";
import { UsersService } from "./users.service";

/**
 * Public (no JwtAuthGuard — that's why it isn't on UsersController): the buyers' organizer page
 * ("trang ban tổ chức"). Only the fields an event page already shows about its organizer.
 */
@Controller("organizers")
export class OrganizersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.usersService.findPublicOrganizer(id);
  }
}
