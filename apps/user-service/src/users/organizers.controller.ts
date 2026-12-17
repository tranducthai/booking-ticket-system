import { Controller, Get, Param, Query } from "@nestjs/common";
import { ListOrganizersQueryDto } from "./dto/list-organizers-query.dto";
import { UsersService } from "./users.service";

/**
 * Public (no JwtAuthGuard — that's why it isn't on UsersController): the buyers' organizer page
 * ("trang ban tổ chức"). Only the fields an event page already shows about its organizer.
 */
@Controller("organizers")
export class OrganizersController {
  constructor(private readonly usersService: UsersService) {}

  /** The directory: verified organizers (same rule as the artists page), A→Z, with their description. */
  @Get()
  list(@Query() query: ListOrganizersQueryDto) {
    return this.usersService.listPublicOrganizers(query);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.usersService.findPublicOrganizer(id);
  }
}
