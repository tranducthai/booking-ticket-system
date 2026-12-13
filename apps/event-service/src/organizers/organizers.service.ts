import { Injectable } from "@nestjs/common";
import { EventStatus } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class OrganizersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Same shape and limits as the artist page's "Lịch diễn" (ArtistsService.findById): listed events only, upcoming soonest first, past newest first. */
  async events(organizerId: string) {
    const now = new Date();
    const listed = { organizerId, status: EventStatus.PUBLISHED, isPublic: true };
    const [upcomingEvents, pastEvents] = await Promise.all([
      this.prisma.event.findMany({ where: { ...listed, endTime: { gte: now } }, include: { category: true }, orderBy: { startTime: "asc" }, take: 20 }),
      this.prisma.event.findMany({ where: { ...listed, endTime: { lt: now } }, include: { category: true }, orderBy: { startTime: "desc" }, take: 12 }),
    ]);
    return { upcomingEvents, pastEvents };
  }
}
