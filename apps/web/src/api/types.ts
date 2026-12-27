// Mirrors the Prisma models/DTOs across services — see docs/spec/07-database-schema.md
// and docs/spec/08-api-contracts.md. Hand-typed against the real controller/service
// responses rather than the docs alone where the two differ (e.g. seat map is one
// combined endpoint today, not layout+state — that split is Phase 8b, not yet built).

export type Role = "CUSTOMER" | "ORGANIZER" | "ADMIN" | "CHECKER";

export type Gender = "MALE" | "FEMALE" | "OTHER";

export interface User {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  avatarUrl: string | null;
  /** "YYYY-MM-DD…" (a date column — read the first 10 chars). */
  dateOfBirth?: string | null;
  gender?: Gender | null;
  /** Số CCCD (12 số) — printed in the QR of every ticket bought; needed before buying. Only on the owner's own profile. */
  nationalId?: string | null;
  organizerDescription?: string | null;
  emailVerifiedAt?: string | null;
  role: Role;
  isOrganizerVerified: boolean;
  isLocked: boolean;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: Pick<User, "id" | "email" | "fullName" | "role">;
}

/** GET /user/users/organizers — narrower than User, this is public (no auth). */
export interface OrganizerProfile {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  isOrganizerVerified: boolean;
}

/** GET /user/organizers/:id — public profile of an organizer account (the buyers' organizer page). */
export interface PublicOrganizer {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  organizerDescription: string | null;
  isOrganizerVerified: boolean;
  createdAt: string;
}

/** GET /event/organizers/:id/events — the organizer's listed events, same limits as an artist's schedule. */
export interface OrganizerEvents {
  upcomingEvents: OrganizerEvent[];
  /** Most recent events that already ended (newest first). */
  pastEvents: OrganizerEvent[];
}

/** An event plus its lowest visible ticket price (null = nothing priced). */
export type OrganizerEvent = EventItem & { minPrice: number | null };

export interface Category {
  id: string;
  name: string;
  slug: string;
}

/** FREE_ENTRY: free, open entry — no tickets, no registration (event page shows "vào cửa tự do"). */
export type TicketMode = "GENERAL" | "SEATMAP" | "FREE_ENTRY";
export type EventStatus = "DRAFT" | "PENDING_APPROVAL" | "PUBLISHED" | "REJECTED" | "CANCELED";

export interface EventItem {
  id: string;
  /** Shown on the buyers' site only while true (an approved event is made public on purpose). */
  isPublic?: boolean;
  organizerId: string;
  categoryId: string;
  category?: Category;
  title: string;
  description: string | null;
  bannerUrl: string | null;
  /** Portrait image for the event cards; falls back to bannerUrl. */
  posterUrl?: string | null;
  galleryUrls: string[];
  maxTicketsPerAccount: number | null;
  // "Ban tổ chức" / terms / age — event-service schema.prisma Event
  organizerName: string | null;
  organizerLogoUrl: string | null;
  organizerDescription: string | null;
  terms: string | null;
  minAge: number | null;
  zoneMapUrl: string | null; // image of the venue's ticket zones, shown above the tiers
  venueName: string;
  venueAddress: string;
  /** Structured address from the creation wizard — null on older events (venueAddress is still the display string). */
  isOnline?: boolean;
  province?: string | null;
  ward?: string | null;
  streetAddress?: string | null;
  startTime: string;
  endTime: string;
  ticketMode: TicketMode;
  status: EventStatus;
  rejectedReason: string | null;
  salesStartTime: string | null;
  salesEndTime: string | null;
  highDemand: boolean;
  /** Organizer opt-in: artist membership cards give presale + discount on this event. */
  memberBenefits?: boolean;
  cancelRequestedAt: string | null;
  cancelRequestReason: string | null;
  canceledAt: string | null;
  cancelReason: string | null;
  postponedAt: string | null;
  createdAt: string;
  showtimes?: Showtime[]; // GET /events/:id only — empty for a single-date event
  ticketTypes?: TicketType[]; // included by GET /events/:id (event-service events.service.ts findById), not by the search/list endpoints
  lineup?: EventArtist[]; // same — GET /events/:id only
  /** Admin promotion in force, as the card badge (public reads only; event-service promotions/). */
  promotion?: PromotionBadge | null;
  /** Every promotion in force — GET /events/:id only, for each tier's struck-through price. */
  promotions?: PublicPromotion[];
}

export type DiscountType = "PERCENT" | "FIXED";

/** The biggest percentage, else the biggest fixed amount, among an event's promotions in force. */
export interface PromotionBadge {
  discountType: DiscountType;
  value: number;
}

/** A promotion in force on a public event: whole event (both ids null), one tier, or one seat-map zone. */
export interface PublicPromotion extends PromotionBadge {
  id: string;
  name: string;
  ticketTypeId: string | null;
  seatZoneId: string | null;
  endsAt: string | null;
}

/** Admin console: GET /event/promotions. */
export interface AdminPromotion {
  id: string;
  eventId: string;
  ticketTypeId: string | null;
  seatZoneId: string | null;
  name: string;
  discountType: DiscountType;
  value: string;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  createdAt: string;
  event: { id: string; title: string; status: EventStatus; isPublic: boolean; ticketMode: TicketMode };
  ticketType: { id: string; name: string; price: string } | null;
  seatZone: { id: string; name: string; price: string } | null;
}

export type ArtistStatus = "PENDING" | "APPROVED" | "REJECTED";

/** GET /event/artists/featured — an Artist plus its next show that still has tickets (null = none). */
export type FeaturedArtist = Artist & { followers: number; nextShowAt: string | null; nextEventId: string | null };

export interface Artist {
  id: string;
  name: string;
  avatarUrl: string | null;
  coverUrl?: string | null;
  /** An organizer's artist starts PENDING until an admin approves or rejects it. */
  status?: ArtistStatus;
  rejectedReason?: string | null;
  bio: string | null;
  socialLinks: Record<string, string> | null;
  isVerified: boolean;
  createdAt: string;
}

/** GET /events/:id's `lineup` — the join row, ordered, with the artist embedded. */
export interface EventArtist {
  id: string;
  eventId: string;
  artistId: string;
  order: number;
  artist: Artist;
}

/** GET /artists/:id — an artist's own page. */
export interface ArtistDetail extends Artist {
  upcomingEvents: EventItem[];
  /** Most recent shows that already ended (newest first). */
  pastEvents: EventItem[];
  membershipPlan: MembershipPlan | null;
}

/** An artist's fan-club card offer (event-service ArtistMembershipPlan). price "0" = free registration. */
export interface MembershipPlan {
  id: string;
  artistId: string;
  name: string;
  price: string;
  durationDays: number;
  discountPercent: number;
  presaleHours: number;
  benefits: string | null;
  isActive: boolean;
}

/** One bought card. Expired = ACTIVE with expiresAt in the past; a renewal can start in the future. */
export interface Membership {
  id: string;
  planId: string;
  artistId: string;
  cardNumber: string;
  status: "ACTIVE" | "CANCELED";
  pricePaid: string;
  discountPercent: number;
  presaleHours: number;
  startsAt: string;
  expiresAt: string;
  canceledAt: string | null;
  artist: { id: string; name: string; avatarUrl: string | null; coverUrl?: string | null };
  plan: { name: string; benefits: string | null };
}

/** GET /events/:id/member-benefits — empty unless the organizer turned member benefits on. */
export interface EventMemberBenefits {
  memberBenefits: boolean;
  offers: Array<{ artistId: string; artistName: string; planId: string; planName: string; price: number; discountPercent: number; presaleHours: number }>;
  member: { artistName: string; cardNumber: string; discountPercent: number; presaleHours: number } | null;
}

export type TicketDeliveryMethod = "E_TICKET" | "PRINT_AT_HOME";

export interface TicketType {
  id: string;
  eventId: string;
  name: string;
  price: string; // Prisma Decimal serializes as a string
  quantityTotal: number;
  quantitySold: number;
  salesStart: string | null;
  salesEnd: string | null;
  deliveryMethod: TicketDeliveryMethod;
  showtimeId: string | null; // set when the event has showtimes — the performance this tier sells
  description: string | null; // what the tier includes ("quyền lợi")
  minPerOrder: number;
  maxPerOrder: number | null;
  isHidden: boolean; // only ever true in the organizer's/admin's view — event-service filters hidden tiers out for everyone else
  /** Standing zone of a seat map that this tier sells (null for an ordinary tier). */
  seatZoneId?: string | null;
}

/** One performance of a multi-date event — event-service schema.prisma Showtime. */
export interface Showtime {
  id: string;
  eventId: string;
  startTime: string;
  endTime: string;
}

export type SeatStatus = "AVAILABLE" | "HELD" | "BOOKED" | "BLOCKED";

export interface Seat {
  id: string;
  zoneId: string;
  row: string;
  number: string;
  status: SeatStatus;
  /** Cell on the hall canvas — null/absent on maps built before the designer. */
  gridRow?: number | null;
  gridCol?: number | null;
}

/** The drawn hall: rows x cols grid, stage above row 0. */
export interface SeatCanvas {
  rows: number;
  cols: number;
  stageLabel: string;
}

export interface SeatZone {
  id: string;
  seatMapId: string;
  name: string;
  price: string;
  isGeneral: boolean;
  capacity: number | null;
  color?: string | null;
  /** Standing zone: the ticket type sold by quantity for it (event-service seat-map layout). */
  ticketTypeId?: string | null;
  /** Standing zone: the canvas cells it covers (a drawn area, no seats on it). */
  areaCells?: Array<{ r: number; c: number }>;
  seats: Seat[];
}

export interface SeatMapData {
  id: string;
  eventId: string;
  canvas?: SeatCanvas | null;
  zones: SeatZone[];
}

// Matches the split GET .../seat-map/layout + .../seat-map/state endpoints
// (docs/spec/11-implementation-roadmap.md Phase 8b) — layout has no status,
// state is just seatId -> status. EventDetailPage merges them client-side
// into a SeatMapData-shaped object for SeatMapView, which doesn't need to
// know the two came from different requests.
export interface SeatMapLayoutZone {
  id: string;
  name: string;
  price: string;
  isGeneral: boolean;
  capacity: number | null;
  color?: string | null;
  /** Standing zone: the ticket type sold by quantity for it (event-service seat-map layout). */
  ticketTypeId?: string | null;
  /** Standing zone: the canvas cells it covers (a drawn area, no seats on it). */
  areaCells?: Array<{ r: number; c: number }>;
  seats: Array<{ id: string; row: string; number: string; gridRow?: number | null; gridCol?: number | null }>;
}

export interface SeatMapLayout {
  id: string;
  eventId: string;
  /** Absent on layouts cached before the designer shipped, null on old-style maps. */
  canvas?: SeatCanvas | null;
  zones: SeatMapLayoutZone[];
}

export type SeatMapState = Record<string, SeatStatus>;

/** OUT: not in line (never joined, left, or the turn ended) · WAITING: in line · ADMITTED: choosing tickets · SOLD_OUT: was in line, nothing left. */
export type WaitingRoomState = "OUT" | "WAITING" | "ADMITTED" | "SOLD_OUT";

export interface WaitingRoomStatus {
  /** The event sells through the waiting room. */
  gated: boolean;
  /** When the room opens for queueing (2 hours before the sale by default); null = open whenever gated. */
  opensAt: string | null;
  salesStartAt: string | null;
  /** How many buyers may choose tickets at once. */
  maxActive: number;
  state: WaitingRoomState;
  position?: number;
  queueLength?: number;
  etaSeconds?: number | null;
  turnEndsAt?: string;
}

export type OrderStatus = "PENDING_PAYMENT" | "PAID" | "TICKET_ISSUED" | "CANCELED" | "EXPIRED";

export interface OrderItem {
  id: string;
  orderId: string;
  ticketTypeId: string | null;
  seatId: string | null;
  price: string;
  quantity: number;
  /** Legacy: set when a refund paid this ticket back (the refund flow no longer exists). */
  refundedAt: string | null;
  /** Set when the holder canceled this ticket themselves (no refund). */
  canceledAt?: string | null;
  /** Set once the ticket was resold to someone else (past resale; the feature was removed). */
  transferredAt?: string | null;
}

export interface Order {
  id: string;
  userId: string;
  /** MEMBERSHIP: an artist's membership card — no eventId, no items; itemLabel names it. */
  /** RESALE: a past resale purchase — the feature was removed, the orders stay on record. */
  kind?: "TICKETS" | "MEMBERSHIP" | "RESALE";
  eventId: string | null;
  membershipPlanId?: string | null;
  itemLabel?: string | null;
  status: OrderStatus;
  subtotal: string;
  /** Taken off by the buyer's membership card (events with member benefits). */
  memberDiscountAmount?: string;
  discountCode: string | null;
  discountAmount: string;
  totalAmount: string;
  expiresAt: string | null;
  createdAt: string;
  items: OrderItem[];
}

export interface OrderStatsDaily {
  date: string;
  revenue: number;
  orders: number;
}

export interface OrderStats {
  eventId?: string;
  eventTitle?: string;
  totalRevenue: number;
  totalOrders: number;
  totalTicketsSold: number;
  byStatus: Record<OrderStatus, number>;
  dailyRevenue: OrderStatsDaily[];
  /** Only present on the admin (system-wide, no eventId) response. */
  topEvents?: Array<{ eventId: string; revenue: number; orders: number }>;
}

export interface Paginated<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}

/** GET /event/events (search) — cursor-paginated, no total count (docs/spec/12-resilience-and-failure-design.md "drop COUNT(*)"). */
export interface CursorPage<T> {
  data: T[];
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
}

export type PaymentStatus = "PENDING" | "SUCCEEDED" | "FAILED";

export interface Payment {
  id: string;
  orderId: string;
  amount: string;
  method: string;
  status: PaymentStatus;
  gatewayTxnId: string | null;
  createdAt: string;
  /** Set only for a still-PENDING bank transfer (method "sepay") — see payment-service sepay.gateway.ts. */
  bankTransfer?: BankTransferInstructions | null;
}

export interface BankTransferInstructions {
  qrImageUrl: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  transferContent: string;
}

export type TicketStatus = "ISSUED" | "USED" | "CANCELED";

/** List endpoints never include the QR (docs/spec/13 §3.4); only the owner's single-ticket read does. */
export interface Ticket {
  id: string;
  orderItemId: string;
  eventId: string;
  userId: string;
  qrVersion: number;
  status: TicketStatus;
  cancelReason: string | null;
  checkedInAt: string | null;
  createdAt: string;
}

export interface TicketDetail extends Ticket {
  /** The static QR (carries the holder's CCCD); null when the ticket isn't usable. */
  qrPayload: string | null;
  /** Online event: the join link — only on a valid/used ticket of its holder. */
  onlineUrl?: string | null;
}

/** GET/PUT /event/events/:id/private-info — organizer & admin only, never on a public read. */
export interface EventPrivateInfo {
  eventId: string;
  onlineUrl?: string | null;
  payoutAccountHolder?: string | null;
  payoutAccountNumber?: string | null;
  payoutBankName?: string | null;
  payoutBankBranch?: string | null;
  invoiceBusinessType?: "INDIVIDUAL" | "COMPANY" | null;
  invoiceName?: string | null;
  invoiceAddress?: string | null;
  invoiceTaxCode?: string | null;
}

export type NotificationType =
  | "ORDER_PAID"
  | "TICKET_ISSUED"
  | "EVENT_REMINDER"
  | "EVENT_APPROVED"
  | "EVENT_REJECTED"
  | "EVENT_CANCELED"
  | "EVENT_POSTPONED"
  | "REFUND_APPROVED"
  | "REFUND_REJECTED";

/** `data` shape varies by type — always at least one of these, set by the notification-service consumer that created it (see apps/notification-service/src/notifications/*, src/inbox/inbox.service.ts). */
export interface NotificationData {
  orderId?: string;
  eventId?: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data: NotificationData | null;
  readAt: string | null;
  createdAt: string;
}

export type StatsBucket = "hour" | "day" | "month";

/** GET /booking/orders/organizer-stats — the organizer's statistics page (paid ticket orders only, revenue net of refunds). */
export interface OrganizerStats {
  bucket: StatsBucket;
  totals: {
    /** Tickets + membership cards, net of completed refunds. */
    revenue: number;
    ticketRevenue: number;
    membershipRevenue: number;
    membershipOrders: number;
    /** Paid orders that got money back (fully or partly). */
    refundedOrders: number;
    /** Everything collected, before refunds. */
    grossRevenue: number;
    refundedAmount: number;
    discountAmount: number;
    orders: number;
    buyers: number;
    repeatBuyers: number;
    /** Tickets still held — not refunded, not canceled by their holder. */
    ticketsSold: number;
    ticketsRefunded: number;
    /** Free tickets their holder canceled (seat back on sale). Paid tickets canceled through an approved refund request are ticketsRefunded. */
    ticketsCanceled: number;
    /** Of ticketsSold, those bought with a membership card (its discount or presale window). */
    ticketsViaMembership: number;
    averageOrderValue: number;
    /** % of orders placed in the range that got paid. */
    conversionRate: number;
  };
  /** `bucket` is "YYYY-MM-DDTHH:MM" in Vietnam time, truncated to the granularity. */
  series: Array<{ bucket: string; revenue: number; orders: number; tickets: number }>;
  byEvent: Array<{ eventId: string; revenue: number; orders: number; buyers: number; tickets: number; canceled: number }>;
  byTicketType: Array<{ ticketTypeId: string | null; seat: boolean; quantity: number; canceled: number; revenue: number }>;
  byStatus: Record<string, number>;
}

/** GET /artists/mine — an artist in the organizer's "Quản lý nghệ sĩ" list. */
export interface MyArtist extends Artist {
  eventCount: number;
  /** Paused: hidden from buyers' lists, no new card sales. */
  isPaused?: boolean;
  /** Events with this artist in the lineup that have not ended (canceled ones don't count). */
  assignedEventCount: number;
  /** Membership cards running now; null for an artist someone else manages. */
  activeCards: number | null;
  canEdit: boolean;
}

/** GET /booking/orders/event-buyers?eventId= — one paid ticket order of the event (money is 0 for an organizer). */
export interface EventBuyerOrder {
  orderId: string;
  kind: "TICKETS" | "RESALE";
  status: OrderStatus;
  createdAt: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  totalAmount: number;
  items: Array<{
    id: string;
    ticketTypeId: string | null;
    seatId: string | null;
    quantity: number;
    price: number;
    canceledAt: string | null;
    refundedAt: string | null;
    transferredAt: string | null;
    /** The holder asked to cancel this ticket and an admin hasn't decided yet — the ticket is still valid. */
    refundRequestedAt: string | null;
  }>;
}
