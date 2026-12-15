import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { LogActivity } from "../activity-log/log-activity.decorator";
import { CurrentActor } from "../auth/current-actor.decorator";
import { RequireAuthGuard } from "../auth/require-auth.guard";
import { Role } from "../auth/role";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CreatePromotionDto, ListPromotionsDto, UpdatePromotionDto } from "./dto/promotion.dto";
import { PromotionsService } from "./promotions.service";

const label = (p: { name: string; discountType: string; value: unknown }) =>
  `"${p.name}" (${p.discountType === "PERCENT" ? `-${Number(p.value)}%` : `-${Number(p.value).toLocaleString("vi-VN")}đ`})`;

/** Admin-only management of automatic discounts. Buyers see them through the public event reads. */
@Controller("promotions")
@UseGuards(RequireAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class PromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Get()
  list(@Query() query: ListPromotionsDto) {
    return this.promotions.list(query.eventId);
  }

  @Post()
  @LogActivity({ action: "promotion.created", targetType: "promotion", summary: ({ result }) => `Tạo khuyến mãi ${label(result)}` })
  create(@CurrentActor() actor: { userId: string }, @Body() dto: CreatePromotionDto) {
    return this.promotions.create(actor.userId, dto);
  }

  @Patch(":id")
  @LogActivity({ action: "promotion.updated", targetType: "promotion", summary: ({ result }) => `Sửa khuyến mãi ${label(result)}${result.isActive ? "" : " — đang tắt"}` })
  update(@Param("id") id: string, @Body() dto: UpdatePromotionDto) {
    return this.promotions.update(id, dto);
  }

  @Delete(":id")
  @LogActivity({ action: "promotion.deleted", targetType: "promotion", summary: ({ result }) => `Xóa khuyến mãi ${label(result)}` })
  remove(@Param("id") id: string) {
    return this.promotions.remove(id);
  }
}
