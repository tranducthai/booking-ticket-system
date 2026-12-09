import { Injectable, NotFoundException } from "@nestjs/common";
import { MembershipStatus } from "../generated/prisma";
import { Role } from "../auth/role";
import { PrismaService } from "../prisma/prisma.service";

interface Viewer {
  userId: string | null;
  role: Role | string | null;
}

/** What the current viewer is to an artist. The catalog (profile, shows) stays in ArtistsService. */
@Injectable()
export class ArtistPageService {
  constructor(private readonly prisma: PrismaService) {}

  /** Drives the artist page's membership button. */
  async viewerState(artistId: string, viewer: Viewer) {
    await this.assertArtist(artistId);
    return { isMember: viewer.userId ? await this.isMember(artistId, viewer.userId) : false };
  }

  private async isMember(artistId: string, userId: string) {
    const now = new Date();
    const n = await this.prisma.artistMembership.count({
      where: { artistId, userId, status: MembershipStatus.ACTIVE, startsAt: { lte: now }, expiresAt: { gt: now } },
    });
    return n > 0;
  }

  private async assertArtist(id: string) {
    const exists = await this.prisma.artist.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException("Artist not found");
  }
}
