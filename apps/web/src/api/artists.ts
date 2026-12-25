import { api } from "./client";
import type { Artist, ArtistStatus, FeaturedArtist, ArtistDetail, Membership, MembershipPlan, MyArtist, Paginated } from "./types";

export const artistsApi = {
  /** Admin: artists waiting for approval; approve (lists + verifies) or reject with a reason. */
  pending: (page = 1) => api.get<Paginated<Artist>>("/event/artists/pending", { params: { page, limit: 50 } }).then((r) => r.data),
  approve: (id: string) => api.patch<Artist>(`/event/artists/${id}/approve`).then((r) => r.data),
  reject: (id: string, reason: string) => api.patch<Artist>(`/event/artists/${id}/reject`, { reason }).then((r) => r.data),

  /** Organizer: artists they created or use in their lineups. `canEdit` = their own and still unverified. */
  mine: (organizerId?: string) => api.get<MyArtist[]>("/event/artists/mine", { params: { organizerId } }).then((r) => r.data),

  /** Public. `verified: true` for the homepage carousel/directory; omitted + `q` for the organizer's lineup picker. */
  search: (params: { q?: string; verified?: boolean; status?: ArtistStatus; page?: number; limit?: number } = {}) =>
    api.get<Paginated<Artist>>("/event/artists", { params }).then((r) => r.data),

  /** Home page "Nghệ sĩ nổi bật": artists with an upcoming show that has tickets (soonest first), then the most followed. */
  featured: () => api.get<FeaturedArtist[]>("/event/artists/featured").then((r) => r.data),

  getById: (id: string) => api.get<ArtistDetail>(`/event/artists/${id}`).then((r) => r.data),

  remove: (id: string) => api.delete<{ id: string; name: string }>(`/event/artists/${id}`).then((r) => r.data),

  /** Organizer (own artist) / admin: how many bought the membership card and how many cards are running. */
  membershipStats: (id: string) =>
    api.get<{ sold: number; buyers: number; active: number; expired: number; canceled: number }>(`/event/artists/${id}/membership-stats`).then((r) => r.data),

  /** Organizer/admin: a new (unverified) artist in the shared directory. */
  create: (data: { name: string; avatarUrl?: string; coverUrl?: string; bio?: string; socialLinks?: Record<string, string>; organizerId?: string }) =>
    api.post<Artist>("/event/artists", data).then((r) => r.data),

  /** Admin: profile fields (shared directory — organizers can't edit an artist). */
  update: (id: string, data: Partial<Pick<Artist, "name" | "avatarUrl" | "coverUrl" | "bio" | "socialLinks">>) =>
    api.patch<Artist>(`/event/artists/${id}`, data).then((r) => r.data),

  /** The signed-in viewer's relation to the artist (anonymous: all false). */
  viewer: (id: string) => api.get<{ isMember: boolean }>(`/event/artists/${id}/viewer`).then((r) => r.data),
  /** Admin: create or edit the artist's membership card. */
  savePlan: (artistId: string, data: Omit<MembershipPlan, "id" | "artistId" | "price"> & { price: number }) =>
    api.put<MembershipPlan>(`/event/artists/${artistId}/membership-plan`, data).then((r) => r.data),

  lineup: {
    attach: (eventId: string, artistId: string) =>
      api.post(`/event/events/${eventId}/artists`, { artistId }).then((r) => r.data),
    detach: (eventId: string, artistId: string) => api.delete(`/event/events/${eventId}/artists/${artistId}`).then((r) => r.data),
  },
};

export const membershipsApi = {
  mine: (status: "active" | "expired" | "canceled") =>
    api.get<Membership[]>("/event/memberships/mine", { params: { status } }).then((r) => r.data),
  cancel: (id: string) => api.post<Membership>(`/event/memberships/${id}/cancel`).then((r) => r.data),
};
