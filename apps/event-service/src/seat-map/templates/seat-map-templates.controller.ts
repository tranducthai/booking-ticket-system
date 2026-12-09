import { Body, Controller, Delete, Get, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentActor } from "../../auth/current-actor.decorator";
import { RequireAuthGuard } from "../../auth/require-auth.guard";
import { Role } from "../../auth/role";
import { Roles } from "../../auth/roles.decorator";
import { RolesGuard } from "../../auth/roles.guard";
import { CreateSeatMapTemplateDto } from "./seat-map-template.dto";
import { SeatMapTemplatesService } from "./seat-map-templates.service";

/** Saved hall designs ("mẫu sơ đồ") — organizers and admins keep their own and reuse them across events. */
@Controller("seat-map-templates")
@UseGuards(RequireAuthGuard, RolesGuard)
@Roles(Role.ORGANIZER, Role.ADMIN)
export class SeatMapTemplatesController {
  constructor(private readonly templates: SeatMapTemplatesService) {}

  @Get()
  list(@CurrentActor() actor: { userId: string }) {
    return this.templates.list(actor.userId);
  }

  @Get(":id")
  get(@Param("id") id: string, @CurrentActor() actor: { userId: string }) {
    return this.templates.get(id, actor.userId);
  }

  @Post()
  create(@CurrentActor() actor: { userId: string }, @Body() dto: CreateSeatMapTemplateDto) {
    return this.templates.create(actor.userId, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string, @CurrentActor() actor: { userId: string }) {
    return this.templates.remove(id, actor.userId);
  }
}
