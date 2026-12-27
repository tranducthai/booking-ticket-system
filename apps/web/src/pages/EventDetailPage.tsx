import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { apiErrorMessage } from "../api/client";
import { eventsApi } from "../api/events";
import { bookingApi, type HoldCartItem } from "../api/booking";
import type { Seat, SeatMapData, SeatStatus, TicketType } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { SeatMapView } from "../components/seatmap/SeatMapView";
import {
  WaitingRoomEntry,
  WaitingRoomQueue,
  WaitingRoomSoldOut,
  WaitingRoomTurnBar,
  WaitingRoomYourTurn,
} from "../components/events/WaitingRoomScreen";
import { Badge } from "../components/ui/Badge";
import { RecommendedEvents } from "../components/events/RecommendedEvents";
import { ShowtimeSchedule } from "../components/events/ShowtimeSchedule";
import { PromoBadge } from "../components/events/PromoBadge";
import { unitPrice } from "../lib/promotions";
import { TicketTierList, ZoneMap } from "../components/events/TicketTierList";
import { isBuyable, tierSale } from "../lib/saleWindow";
import { MemberBenefitsBox } from "../components/events/MemberBenefitsBox";
import { OrganizerOtherEvents } from "../components/events/OrganizerOtherEvents";
import { RichContent } from "../components/ui/RichContent";
import { RichText } from "../components/ui/RichText";
import { PageSpinner } from "../components/ui/Spinner";
import { useFavorites } from "../hooks/useFavorites";
import { useSeatMapLive } from "../hooks/useSeatMapLive";
import { useNow, useWaitingRoom } from "../hooks/useWaitingRoom";
import { ImageGallery } from "../components/ui/ImageGallery";
import { formatDateTime, formatDateTimeRange, formatVnd } from "../lib/format";
import { saveTicketDraft, takeTicketDraft } from "../lib/ticketDraft";
import { tr } from "../i18n";

/** id of the ticket section — where "Mua vé" brings a buyer back after signing in. */
const TICKETS_SECTION = "thong-tin-ve";

export function EventDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();

  const { data: event, isLoading } = useQuery({ queryKey: ["event", id], queryFn: () => eventsApi.getById(id) });

  // docs/spec/12-resilience-and-failure-design.md §2.10 — a big on-sale sells through the waiting room: from
  // `opensAt` (2 hours before the sale) the ticket section turns into "Vào phòng chờ", and only buyers the queue
  // has let in see the tickets, for a limited turn.
  const waitingRoom = useWaitingRoom(id);
  const room = waitingRoom.status;
  const gated = !!room?.gated;
  // Ticks every second only for a gated event (countdowns, the room opening) — no needless re-renders otherwise.
  const now = useNow(gated);
  const admitted = room?.state === "ADMITTED";
  const roomOpen = gated && (!room?.opensAt || now >= new Date(room.opensAt).getTime());
  const canChooseTickets = !gated || admitted;
  const [turnSeen, setTurnSeen] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const favorites = useFavorites(event ? [event.id] : []);

  const isSeatMap = event?.ticketMode === "SEATMAP";
  const isFreeEntry = event?.ticketMode === "FREE_ENTRY";

  const { data: layout } = useQuery({
    queryKey: ["seat-map-layout", id],
    queryFn: () => eventsApi.seatMap.getLayout(id),
    enabled: isSeatMap && canChooseTickets,
  });
  const live = useSeatMapLive(id, isSeatMap && canChooseTickets);
  const { data: state } = useQuery({
    queryKey: ["seat-map-state", id],
    queryFn: () => eventsApi.seatMap.getState(id),
    enabled: isSeatMap && canChooseTickets,
    // Colours arrive over the seat-map socket (useSeatMapLive); this poll is only the safety net — slow while the socket
    // is up (it also catches a hold that expired quietly in Redis), fast again if the socket drops.
    refetchInterval: live ? 10_000 : 3000,
  });
  // Merge the two into the shape SeatMapView expects — it doesn't need to
  // know layout and state came from separate cached/polled requests.
  const seatMap: SeatMapData | undefined = layout
    ? {
        id: layout.id,
        eventId: layout.eventId,
        canvas: layout.canvas ?? null,
        zones: layout.zones.map((z) => ({
          ...z,
          seatMapId: layout.id,
          seats: z.seats.map((s) => ({ ...s, zoneId: z.id, status: (state?.[s.id] ?? "AVAILABLE") as SeatStatus })),
        })),
      }
    : undefined;

  const { data: memberBenefits } = useQuery({
    queryKey: ["member-benefits", id, isAuthenticated],
    queryFn: () => eventsApi.memberBenefits(id),
    enabled: !!event?.memberBenefits && !isFreeEntry,
  });


  const [selectedSeats, setSelectedSeats] = useState<Map<string, Seat>>(new Map());
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  // Back from signing in (lib/returnTo.ts → /events/:id#thong-tin-ve): put back the tickets they had picked
  // (lib/ticketDraft.ts) and bring the ticket section into view. Seats come back once the seat map has loaded,
  // and only those still free.
  const { hash } = useLocation();
  const [draftSeatIds, setDraftSeatIds] = useState<string[]>([]);
  useEffect(() => {
    if (!event || !isAuthenticated) return;
    const draft = takeTicketDraft(event.id);
    if (draft) {
      const tiers = new Set((event.ticketTypes ?? []).map((t: TicketType) => t.id));
      setQuantities(Object.fromEntries(Object.entries(draft.quantities).filter(([ttId]) => tiers.has(ttId))));
      setDraftSeatIds(draft.seatIds);
    }
    if (hash === `#${TICKETS_SECTION}`) document.getElementById(TICKETS_SECTION)?.scrollIntoView();
    // Once per loaded event and sign-in, not on every change of the hash.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id, isAuthenticated]);
  useEffect(() => {
    if (draftSeatIds.length === 0 || !seatMap) return;
    const free = seatMap.zones.flatMap((z) => z.seats).filter((s) => draftSeatIds.includes(s.id) && s.status === "AVAILABLE");
    setSelectedSeats(new Map(free.map((s) => [s.id, s])));
    setDraftSeatIds([]);
  }, [draftSeatIds, seatMap]);

  const holdMutation = useMutation({
    // A free registration (0đ) is confirmed right away — there's nothing to pay.
    mutationFn: async (items: HoldCartItem[]) => {
      const order = await bookingApi.hold(id, items);
      return Number(order.totalAmount) === 0 ? bookingApi.confirmFree(order.id) : order;
    },
    onSuccess: (order) => {
      // Holding ends a waiting-room turn (booking-service hands the slot to the next person).
      qc.invalidateQueries({ queryKey: ["waiting-room", id] });
      navigate(Number(order.totalAmount) === 0 ? `/orders/${order.id}` : `/checkout/${order.id}`);
    },
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể đặt vé — vui lòng thử lại."))),
  });

  function toggleSeat(seat: Seat) {
    setSelectedSeats((prev) => {
      const next = new Map(prev);
      if (next.has(seat.id)) next.delete(seat.id);
      else if (next.size < 8) next.set(seat.id, seat);
      return next;
    });
  }

  function submitHold() {
    setError(null);
    if (!isAuthenticated) {
      saveTicketDraft(id, { quantities, seatIds: [...selectedSeats.keys()] });
      navigate("/login", { state: { from: { pathname: `/events/${id}`, hash: `#${TICKETS_SECTION}` } } });
      return;
    }
    // A seat-map event can mix picked seats with standing-zone tickets (by quantity, via their ticket types).
    const byQuantity: HoldCartItem[] = Object.entries(quantities)
      .filter(([, q]) => q > 0)
      .map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));
    const items: HoldCartItem[] = isSeatMap ? [...[...selectedSeats.keys()].map((seatId) => ({ seatId })), ...byQuantity] : byQuantity;
    if (items.length === 0) {
      setError(isSeatMap ? tr("Chọn ít nhất một ghế hoặc vé khu đứng.") : tr("Chọn số lượng vé."));
      return;
    }
    holdMutation.mutate(items);
  }

  function joinWaitingRoom() {
    setJoinError(null);
    if (!isAuthenticated) {
      navigate("/login", { state: { from: { pathname: `/events/${id}`, hash: `#${TICKETS_SECTION}` } } });
      return;
    }
    waitingRoom.join.mutate(undefined, {
      onError: (err) => setJoinError(apiErrorMessage(err, tr("Không thể vào phòng chờ — vui lòng thử lại."))),
    });
  }

  // Once the sale is on, a signed-in buyer doesn't have to press "Vào phòng chờ": they join by themselves, and with
  // nobody in line and a free slot the server lets them straight in — the tickets show at once, with no "your turn"
  // screen. Only if there is a line do they see it. Before the sale, the room is a wait anyway, so the button stays.
  const saleStarted = gated && (!room?.salesStartAt || now >= new Date(room.salesStartAt).getTime());
  const [autoJoined, setAutoJoined] = useState(false);
  const autoJoin = roomOpen && saleStarted && isAuthenticated && room?.state === "OUT" && !autoJoined;
  useEffect(() => {
    if (!autoJoin) return;
    setAutoJoined(true);
    setJoinError(null);
    waitingRoom.join.mutate(undefined, {
      onSuccess: (s) => {
        if (s.state === "ADMITTED" && s.turnEndsAt) setTurnSeen(s.turnEndsAt);
      },
      onError: (err) => setJoinError(apiErrorMessage(err, tr("Không thể vào phòng chờ — vui lòng thử lại."))),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once when the conditions are first met
  }, [autoJoin]);

  // Each waiting-room screen replaces the whole page: start it at the top, not at the scroll position of the ticket section.
  const roomScreen =
    room?.state === "WAITING" || room?.state === "SOLD_OUT" ? room.state : admitted && room?.turnEndsAt && turnSeen !== room.turnEndsAt ? "YOUR_TURN" : "PAGE";
  useEffect(() => {
    if (roomScreen !== "PAGE") window.scrollTo(0, 0);
  }, [roomScreen]);

  if (isLoading) return <PageSpinner />;
  if (!event) return <div className="container-page py-20 text-center text-ink-500">{tr("Không tìm thấy sự kiện.")}</div>;

  if (roomScreen === "WAITING" && room) {
    return (
      <WaitingRoomQueue
        eventTitle={event.title}
        status={room}
        startPosition={waitingRoom.startPosition}
        now={now}
        onLeave={() => waitingRoom.leave.mutate()}
        leaving={waitingRoom.leave.isPending}
      />
    );
  }
  if (roomScreen === "SOLD_OUT") {
    return (
      <WaitingRoomSoldOut
        onBrowse={() => {
          waitingRoom.leave.mutate();
          navigate("/events");
        }}
      />
    );
  }
  if (roomScreen === "YOUR_TURN" && room?.turnEndsAt) {
    return <WaitingRoomYourTurn turnEndsAt={room.turnEndsAt} now={now} onContinue={() => setTurnSeen(room.turnEndsAt!)} />;
  }

  // List prices, and what the admin promotions in force take off them (event-service applies the same rule at hold time).
  let promoDiscount = 0;
  const quantityTotal = Object.entries(quantities).reduce((sum, [ttId, q]) => {
    const tt = event.ticketTypes?.find((t: TicketType) => t.id === ttId);
    const price = Number(tt?.price ?? 0);
    promoDiscount += (price - unitPrice(event.promotions, { ticketTypeId: ttId, seatZoneId: tt?.seatZoneId }, price)) * q;
    return sum + price * q;
  }, 0);
  const quantityCount = Object.values(quantities).reduce((a, b) => a + b, 0);
  const selectedTotal = isSeatMap
    ? [...selectedSeats.values()].reduce((sum, s) => {
        const zone = seatMap?.zones.find((z) => z.id === s.zoneId);
        const price = Number(zone?.price ?? 0);
        promoDiscount += price - unitPrice(event.promotions, { seatZoneId: s.zoneId }, price);
        return sum + price;
      }, 0) + quantityTotal
    : quantityTotal;
  const selectedCount = isSeatMap ? selectedSeats.size + quantityCount : quantityCount;
  // Event-level sales window, for the summary box — the server (event-service purchase-check) is what enforces it, per tier too.
  const presaleHours = memberBenefits?.member?.presaleHours ?? 0;
  // A seat map sells on the event's dates; otherwise every ticket category has its own (lib/saleWindow.ts).
  const categories = event.ticketMode === "SEATMAP" ? [] : (event.ticketTypes ?? []);
  const windows = (categories.length > 0 ? categories : [{ salesStart: null, salesEnd: null }]).map((t) => tierSale(t, event, presaleHours, now));
  const salesClosed = windows.every((w) => w.state === "ended");
  const waiting = windows.filter((w) => w.state === "notYet" && w.opensAt).sort((a, b) => a.opensAt!.getTime() - b.opensAt!.getTime());
  const notOpenYet = !windows.some(isBuyable) && waiting.length > 0;
  const nextOpening = waiting[0]?.opensAt ?? null;
  const inPresale = !windows.some((w) => w.state === "open") && windows.some((w) => w.state === "presale");
  const salesStart = windows.map((w) => w.opensAt).filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
  const salesBlocked = salesClosed || (notOpenYet && !inPresale);
  // Same order as booking-service: the promotion first, the membership discount on what's left.
  const memberDiscount = Math.floor(((selectedTotal - promoDiscount) * (memberBenefits?.member?.discountPercent ?? 0)) / 100);
  const hasOrganizer = Boolean(event.organizerName || event.organizerDescription || event.organizerLogoUrl);
  const hasShowtimes = !isSeatMap && (event.showtimes?.length ?? 0) > 0;
  const sections = [
    { id: "gioi-thieu", label: tr("Giới thiệu") },
    // A free-entry event has nothing to buy, so it gets no ticket section at all.
    ...(isFreeEntry ? [] : [{ id: "thong-tin-ve", label: isSeatMap ? tr("Chọn ghế") : tr("Thông tin vé") }]),
    ...(hasOrganizer ? [{ id: "organizer", label: tr("Ban tổ chức") }] : []),
    ...(event.terms ? [{ id: "dieu-khoan", label: tr("Điều khoản") }] : []),
  ];

  // The room is open but this account isn't choosing tickets: the ticket section becomes "Vào phòng chờ".
  const showWaitingRoomEntry = roomOpen && !admitted;

  return (
    <div>
      {admitted && room?.turnEndsAt && <WaitingRoomTurnBar turnEndsAt={room.turnEndsAt} now={now} />}
      {/* The whole banner is shown (object-contain, nothing cropped); a blurred copy fills the sides. */}
      <div className="relative h-64 w-full overflow-hidden bg-gradient-to-br from-ink-800 to-ink-900 sm:h-96">
        {event.bannerUrl && (
          <>
            <img src={event.bannerUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
            <img src={event.bannerUrl} alt={event.title} className="relative h-full w-full object-contain" />
          </>
        )}
      </div>

      <div className="container-page -mt-10 grid grid-cols-1 gap-8 pb-24 lg:grid-cols-3">
        {/* min-w-0: a grid column otherwise grows to its widest child and pushed the page sideways on phones. */}
        <div className="min-w-0 lg:col-span-2">
          <div className="card relative p-6 sm:p-8">
            <div className="flex items-start justify-between gap-3">
              {event.category && <Badge tone="brand">{tr(event.category.name)}</Badge>}
              {favorites.enabled && (
                <button
                  type="button"
                  onClick={() => favorites.toggle(event.id)}
                  className="flex items-center gap-1.5 rounded-full border border-ink-100 px-3 py-1.5 text-sm font-semibold text-ink-600 hover:border-brand-300 hover:text-brand-600"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill={favorites.isFavorited(event.id) ? "#E8462A" : "none"}>
                    <path
                      d="M12 20s-7.5-4.6-9.7-9A5.4 5.4 0 0112 6.5 5.4 5.4 0 0121.7 11c-2.2 4.4-9.7 9-9.7 9Z"
                      stroke={favorites.isFavorited(event.id) ? "#E8462A" : "currentColor"}
                      strokeWidth="1.8"
                    />
                  </svg>
                  {favorites.isFavorited(event.id) ? tr("Đã lưu") : tr("Lưu sự kiện")}
                </button>
              )}
            </div>
            <h1 className="mt-3 text-3xl">{event.title}</h1>
            {event.promotion && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-[#C2361E]">
                <PromoBadge badge={event.promotion} className="px-2 py-1 text-xs" />
                {(event.promotions ?? []).map((p) => p.name).filter((n, i, all) => all.indexOf(n) === i).join(" · ")}
              </p>
            )}

            <div className="mt-5 space-y-3 text-sm">
              <InfoRow
                icon="calendar"
                text={
                  hasShowtimes && event.showtimes!.length > 1
                    ? tr("{{length}} buổi · từ {{v1}} đến {{v2}}", { length: event.showtimes!.length, v1: formatDateTime(event.startTime), v2: formatDateTime(event.endTime) })
                    : formatDateTimeRange(event.startTime, event.endTime)
                }
              />
              <InfoRow icon="pin" text={`${event.venueName} · ${event.venueAddress}`} />
              {event.minAge != null && event.minAge > 0 && (
                <p>
                  <Badge tone="warning">{tr("Dành cho khán giả từ")}{" "}{event.minAge}{" "}{tr("tuổi trở lên")}</Badge>
                </p>
              )}
            </div>
          </div>

          <nav className="sticky top-16 z-10 mt-6 flex gap-1 overflow-x-auto rounded-xl border border-ink-100 bg-white/95 p-1.5 text-sm font-semibold backdrop-blur">
            {sections.map((sec) => (
              <a key={sec.id} href={`#${sec.id}`} className="whitespace-nowrap rounded-lg px-4 py-2 text-ink-600 hover:bg-ink-50 hover:text-brand-600">
                {sec.label}
              </a>
            ))}
          </nav>

          <section id="gioi-thieu" className="card mt-6 scroll-mt-32 p-6 sm:p-8">
            <h2 className="text-xl">{tr("Giới thiệu")}</h2>
            {event.description ? (
              <RichContent value={event.description} className="mt-4" />
            ) : (
              <p className="mt-4 text-sm text-ink-400">{tr("Ban tổ chức chưa cập nhật mô tả cho sự kiện này.")}</p>
            )}

            {event.galleryUrls.length > 0 && (
              <div className="mt-6 border-t border-ink-100 pt-6">
                <p className="label mb-3">{tr("Ảnh minh họa")}</p>
                <ImageGallery urls={event.galleryUrls} alt={event.title} />
              </div>
            )}

            {event.lineup && event.lineup.length > 0 && (
              <div className="mt-6 border-t border-ink-100 pt-6">
                <p className="label mb-3">{tr("Nghệ sĩ tham gia")}</p>
                <div className="flex flex-wrap gap-4">
                  {event.lineup.map((l) => (
                    <Link
                      key={l.id}
                      to={`/artists/${l.artist.id}`}
                      className="flex items-center gap-2 rounded-full border border-ink-100 py-1.5 pl-1.5 pr-4 text-sm font-semibold text-ink-700 hover:border-brand-300"
                    >
                      {l.artist.avatarUrl ? (
                        <img src={l.artist.avatarUrl} alt={l.artist.name} className="h-8 w-8 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-800 text-xs font-bold text-white">
                          {l.artist.name[0]?.toUpperCase()}
                        </span>
                      )}
                      {l.artist.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {event.isOnline ? (
              <div className="mt-6 border-t border-ink-100 pt-6">
                <p className="label">{tr("Địa điểm")}</p>
                <p className="text-sm text-ink-600">
                  <span className="font-semibold text-ink-800">{tr("Sự kiện trực tuyến")}</span> · {event.venueName}{tr(". Link tham gia hiển thị trong vé của bạn sau khi mua.")}
                </p>
              </div>
            ) : (
              <div className="mt-6 border-t border-ink-100 pt-6">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="label mb-0">{tr("Địa điểm")}</p>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.venueName}, ${event.venueAddress}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold text-brand-600 hover:underline"
                  >
                    {tr("Mở Google Maps ↗")}
                  </a>
                </div>
                <p className="mb-3 text-sm text-ink-600">
                  <span className="font-semibold text-ink-800">{event.venueName}</span> · {event.venueAddress}
                </p>
                <iframe
                  title={tr("Bản đồ địa điểm")}
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(`${event.venueName}, ${event.venueAddress}`)}&output=embed`}
                  className="h-64 w-full rounded-xl border border-ink-100"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            )}
          </section>

          {!isFreeEntry && (
          <section id={TICKETS_SECTION} className="card mt-6 scroll-mt-32 p-6 sm:p-8">
            <h2 className="text-xl">{isSeatMap ? tr("Chọn ghế") : tr("Thông tin vé")}</h2>
            {event.maxTicketsPerAccount != null && (
              <p className="mt-1 text-sm text-ink-500">{tr("Mỗi tài khoản tối đa")}{" "}{event.maxTicketsPerAccount}{" "}{tr("vé cho sự kiện này.")}</p>
            )}
            {memberBenefits && <MemberBenefitsBox benefits={memberBenefits} salesStart={salesStart} />}
            {event.zoneMapUrl && (
              <div className="mt-5">
                <p className="label mb-2">{tr("Sơ đồ hạng mục vé")}</p>
                <ZoneMap url={event.zoneMapUrl} alt={tr("Sơ đồ khu vực — {{title}}", { title: event.title })} />
              </div>
            )}
            {showWaitingRoomEntry ? (
              <WaitingRoomEntry onJoin={joinWaitingRoom} joining={waitingRoom.join.isPending} error={joinError} signInToBuy={saleStarted && !isAuthenticated} />
            ) : (
            <div className="mt-5">
              {isSeatMap ? (
                seatMap ? (
                  <SeatMapView
                    seatMap={seatMap}
                    promotions={event.promotions}
                    selectedSeatIds={new Set(selectedSeats.keys())}
                    onToggleSeat={toggleSeat}
                    standing={{
                      ticketTypes: event.ticketTypes ?? [],
                      quantities,
                      onQuantityChange: (ticketTypeId, quantity) => setQuantities((q) => ({ ...q, [ticketTypeId]: quantity })),
                    }}
                  />
                ) : (
                  <PageSpinner />
                )
              ) : hasShowtimes ? (
                  <ShowtimeSchedule
                    showtimes={event.showtimes!}
                    tiers={event.ticketTypes ?? []}
                    quantities={quantities}
                    onQuantitiesChange={setQuantities}
                    maxTicketsPerAccount={event.maxTicketsPerAccount}
                    sales={event}
                    presaleHours={presaleHours}
                    promotions={event.promotions}
                    onBuy={submitHold}
                    buying={holdMutation.isPending}
                    error={error}
                  />
              ) : (
                  <TicketTierList
                    tiers={event.ticketTypes ?? []}
                    quantities={quantities}
                    onChange={(tierId, v) => setQuantities((q) => ({ ...q, [tierId]: v }))}
                    maxTicketsPerAccount={event.maxTicketsPerAccount}
                    sales={event}
                    presaleHours={presaleHours}
                    promotions={event.promotions}
                  />
              )}
            </div>
            )}
          </section>
          )}

          {hasOrganizer && (
            <section id="organizer" className="card mt-6 scroll-mt-32 p-6 sm:p-8">
              <h2 className="text-xl">{tr("Ban tổ chức")}</h2>
              <div className="mt-4 flex items-start gap-4">
                {event.organizerLogoUrl ? (
                  <img src={event.organizerLogoUrl} alt={event.organizerName ?? ""} className="h-16 w-16 shrink-0 rounded-xl border border-ink-100 object-cover" />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-ink-800 text-xl font-bold text-white">
                    {(event.organizerName ?? "?")[0]?.toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  {event.organizerName && <p className="text-base font-bold text-ink-900">{event.organizerName}</p>}
                  {event.organizerDescription && <RichText text={event.organizerDescription} className="mt-1" />}
                  <Link to={`/organizers/${event.organizerId}`} className="mt-2 inline-block text-sm font-semibold text-brand-600 hover:underline">
                    {tr("Xem trang ban tổ chức")}
                  </Link>
                </div>
              </div>
              <OrganizerOtherEvents organizerId={event.organizerId} organizerName={event.organizerName ?? null} eventId={event.id} />
            </section>
          )}

          {event.terms && (
            <section id="dieu-khoan" className="card mt-6 scroll-mt-32 p-6 sm:p-8">
              <h2 className="text-xl">{tr("Điều khoản & lưu ý")}</h2>
              <RichText text={event.terms} className="mt-4" />
            </section>
          )}
        </div>

        <aside className="min-w-0 lg:col-span-1">
          {!isFreeEntry && !showWaitingRoomEntry && (
          <div className="card sticky top-24 p-6">
            <p className="text-sm font-semibold text-ink-500">{tr("Tóm tắt")}</p>
            <div className="mt-3 flex items-center justify-between text-sm">
              <span className="text-ink-500">{tr("Đã chọn")}</span>
              <span className="font-semibold">{selectedCount} {isSeatMap ? tr("ghế") : tr("vé")}</span>
            </div>
            {promoDiscount > 0 && (
              <div className="mt-2 flex items-center justify-between text-sm text-[#C2361E]">
                <span>{tr("Khuyến mãi")}</span>
                <span className="font-semibold">−{formatVnd(promoDiscount)}</span>
              </div>
            )}
            {memberDiscount > 0 && (
              <div className="mt-2 flex items-center justify-between text-sm text-emerald-600">
                <span>{tr("Ưu đãi thành viên −")}{memberBenefits!.member!.discountPercent}%</span>
                <span className="font-semibold">−{formatVnd(memberDiscount)}</span>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between text-base">
              <span className="font-bold text-ink-800">{tr("Tạm tính")}</span>
              <span className="font-extrabold text-brand-600">{selectedCount > 0 && selectedTotal === 0 ? tr("Miễn phí") : formatVnd(selectedTotal - promoDiscount - memberDiscount)}</span>
            </div>
            {salesClosed ? (
              <p className="mt-3 rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-600">
                {tr("Đã hết thời gian bán vé.")}
              </p>
            ) : inPresale ? (
              <p className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
                {tr("Bạn đang mua sớm dành cho thành viên")}{salesStart ? tr(" — mở bán chung lúc {{v0}}", { v0: formatDateTime(salesStart.toISOString()) }) : ""}.
              </p>
            ) : notOpenYet ? (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{tr("Vé mở bán sớm nhất lúc")}{" "}{formatDateTime(nextOpening!.toISOString())}.</p>
            ) : null}
            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
            <button
              onClick={submitHold}
              disabled={holdMutation.isPending || selectedCount === 0 || salesBlocked}
              className="btn-primary mt-5 w-full py-3 text-base"
            >
              {holdMutation.isPending
                ? tr("Đang xử lý...")
                : selectedCount > 0 && selectedTotal === 0
                  ? tr("Đăng ký miễn phí")
                  : tr("Mua vé")}
            </button>
            <p className="mt-3 text-center text-xs text-ink-400">
              {selectedCount > 0 && selectedTotal === 0 ? tr("Vé miễn phí — đăng ký xong là có vé ngay.") : tr("Vé được giữ cho bạn trong 10 phút để hoàn tất thanh toán.")}
            </p>
          </div>
          )}
        </aside>
      </div>

      <RecommendedEvents eventId={event.id} />
    </div>
  );
}

function InfoRow({ icon, text }: { icon: "calendar" | "pin"; text: string }) {
  return (
    <div className="flex items-start gap-2.5 text-ink-600">
      <svg viewBox="0 0 24 24" fill="none" className="mt-0.5 h-4.5 w-4.5 shrink-0 text-brand-500">
        {icon === "calendar" ? (
          <>
            <rect x="4" y="5" width="16" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M4 10h16M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M12 21s7-6.5 7-11.5A7 7 0 105 9.5C5 14.5 12 21 12 21Z" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="9.5" r="2.2" stroke="currentColor" strokeWidth="1.6" />
          </>
        )}
      </svg>
      <span>{text}</span>
    </div>
  );
}
