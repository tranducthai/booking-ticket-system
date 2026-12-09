import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateSeatMapTemplateDto } from "./seat-map-template.dto";

const MAX_TEMPLATES_PER_OWNER = 50;

type Summary = { rows: number | null; cols: number | null; zones: number; seats: number; standingAreas: number };

function summarize(data: unknown): Summary {
  const d = data as { canvas?: { rows: number; cols: number }; zones?: Array<{ isGeneral?: boolean; cells?: unknown[] }> };
  const zones = d.zones ?? [];
  return {
    rows: d.canvas?.rows ?? null,
    cols: d.canvas?.cols ?? null,
    zones: zones.length,
    seats: zones.filter((z) => !z.isGeneral).reduce((n, z) => n + (z.cells?.length ?? 0), 0),
    standingAreas: zones.filter((z) => z.isGeneral).length,
  };
}

/** Hall designs saved for reuse — private to the account that saved them. */
@Injectable()
export class SeatMapTemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ownerId: string) {
    const rows = await this.prisma.seatMapTemplate.findMany({ where: { ownerId }, orderBy: { createdAt: "desc" } });
    return rows.map((t) => ({ id: t.id, name: t.name, createdAt: t.createdAt, ...summarize(t.data) }));
  }

  async get(id: string, ownerId: string) {
    const t = await this.prisma.seatMapTemplate.findUnique({ where: { id } });
    if (!t) throw new NotFoundException("Không tìm thấy mẫu sơ đồ");
    if (t.ownerId !== ownerId) throw new ForbiddenException("Mẫu này không phải của bạn");
    return { id: t.id, name: t.name, createdAt: t.createdAt, data: t.data };
  }

  async create(ownerId: string, dto: CreateSeatMapTemplateDto) {
    const names = dto.data.zones.map((z) => z.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) throw new BadRequestException("Tên các khu trong mẫu không được trùng nhau");
    if ((await this.prisma.seatMapTemplate.count({ where: { ownerId } })) >= MAX_TEMPLATES_PER_OWNER) {
      throw new BadRequestException(`Tối đa ${MAX_TEMPLATES_PER_OWNER} mẫu — hãy xoá bớt mẫu cũ`);
    }
    const t = await this.prisma.seatMapTemplate.create({ data: { ownerId, name: dto.name, data: JSON.parse(JSON.stringify(dto.data)) } });
    return { id: t.id, name: t.name, createdAt: t.createdAt, ...summarize(t.data) };
  }

  async remove(id: string, ownerId: string) {
    const { count } = await this.prisma.seatMapTemplate.deleteMany({ where: { id, ownerId } });
    if (count === 0) throw new NotFoundException("Không tìm thấy mẫu sơ đồ");
    return { deleted: true };
  }
}
