import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiErrorMessage } from "../../api/client";
import { eventsApi } from "../../api/events";
import { promotionsApi, type PromotionInput } from "../../api/promotions";
import type { AdminPromotion, DiscountType, EventItem } from "../../api/types";
import { PromoBadge } from "../../components/events/PromoBadge";
import { Badge } from "../../components/ui/Badge";
import { formatDateTime, formatVnd } from "../../lib/format";

/** ISO -> <input type="datetime-local"> value (local time, minutes). */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type Scope = "event" | "tier";

interface FormState {
  eventId: string;
  scope: Scope;
  /** A ticket type id (GENERAL) or a seat zone id (SEATMAP). */
  targetId: string;
  name: string;
  discountType: DiscountType;
  value: string;
  startsAt: string;
  endsAt: string;
}

const EMPTY: FormState = { eventId: "", scope: "event", targetId: "", name: "", discountType: "PERCENT", value: "", startsAt: "", endsAt: "" };

/** Whether a promotion is taking money off right now, and if not, why. */
export function statusOf(p: AdminPromotion, now: number): { tone: "success" | "warning" | "neutral" | "brand"; label: string } {
  if (!p.isActive) return { tone: "neutral", label: "Đã tắt" };
  if (p.endsAt && new Date(p.endsAt).getTime() <= now) return { tone: "neutral", label: "Đã kết thúc" };
  if (p.event.status === "CANCELED") return { tone: "neutral", label: "Sự kiện đã hủy" };
  if (p.event.status !== "PUBLISHED" || !p.event.isPublic) return { tone: "warning", label: "Chưa áp dụng — sự kiện chưa công khai" };
  if (p.startsAt && new Date(p.startsAt).getTime() > now) return { tone: "brand", label: `Bắt đầu ${formatDateTime(p.startsAt)}` };
  return { tone: "success", label: "Đang áp dụng" };
}

const isPublicEvent = (e: Pick<EventItem, "status" | "isPublic">) => e.status === "PUBLISHED" && !!e.isPublic;

export function AdminPromotionsPage() {
  const qc = useQueryClient();
  // "Tạo khuyến mãi" on an event's admin page links here with ?event=<id> to preselect it.
  const [params] = useSearchParams();
  const [form, setForm] = useState<FormState>(() => ({ ...EMPTY, eventId: params.get("event") ?? "" }));
  const [editing, setEditing] = useState<AdminPromotion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [eventQuery, setEventQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const set = (patch: Partial<FormState>) => {
    setError(null);
    setForm((f) => ({ ...f, ...patch }));
  };

  const { data: promotions, isLoading } = useQuery({ queryKey: ["admin-promotions"], queryFn: () => promotionsApi.list() });
  const { data: eventPage } = useQuery({
    queryKey: ["admin-promotion-events", eventQuery],
    queryFn: () => eventsApi.adminList({ q: eventQuery || undefined, limit: 50 }),
    enabled: !editing,
  });
  const eventOptions = (eventPage?.data ?? []).filter((e) => e.status !== "CANCELED");

  // The chosen event's tiers (GENERAL) or zones (SEATMAP), to aim a promotion at one of them.
  const { data: event } = useQuery({ queryKey: ["event", form.eventId], queryFn: () => eventsApi.getById(form.eventId), enabled: !!form.eventId });
  const isSeatMap = event?.ticketMode === "SEATMAP";
  const { data: layout } = useQuery({
    queryKey: ["seat-map-layout", form.eventId],
    queryFn: () => eventsApi.seatMap.getLayout(form.eventId),
    enabled: !!form.eventId && isSeatMap,
  });
  const targets = useMemo(
    () =>
      isSeatMap
        ? (layout?.zones ?? []).map((z) => ({ id: z.id, name: z.name, price: Number(z.price) }))
        : (event?.ticketTypes ?? []).map((t) => ({ id: t.id, name: t.name, price: Number(t.price) })),
    [isSeatMap, layout, event],
  );
  const target = targets.find((t) => t.id === form.targetId);
  const canTargetTier = !!event && event.ticketMode !== "FREE_ENTRY";

  useEffect(() => {
    if (!canTargetTier && form.scope === "tier") set({ scope: "event", targetId: "" });
  }, [canTargetTier, form.scope]);

  const value = Number(form.value);
  const sample = target?.price ?? (targets.length ? Math.max(...targets.map((t) => t.price)) : null);
  const sampleOff = sample && value > 0 ? Math.min(sample, form.discountType === "PERCENT" ? Math.floor((sample * Math.min(value, 100)) / 100) : value) : 0;

  const validate = (): string | null => {
    if (!form.eventId) return "Chọn sự kiện";
    if (form.scope === "tier" && !form.targetId) return isSeatMap ? "Chọn khu vực" : "Chọn hạng vé";
    if (form.name.trim().length < 2 || form.name.trim().length > 80) return "Tên khuyến mãi từ 2 đến 80 ký tự";
    if (!Number.isInteger(value) || value < 1) return "Mức giảm phải là số nguyên lớn hơn 0";
    if (form.discountType === "PERCENT" && value > 100) return "Giảm theo % phải từ 1 đến 100";
    if (form.startsAt && form.endsAt && new Date(form.endsAt) <= new Date(form.startsAt)) return "Thời gian kết thúc phải sau thời gian bắt đầu";
    return null;
  };

  const payload = (): PromotionInput => ({
    eventId: form.eventId,
    ticketTypeId: form.scope === "tier" && !isSeatMap ? form.targetId : null,
    seatZoneId: form.scope === "tier" && isSeatMap ? form.targetId : null,
    name: form.name.trim(),
    discountType: form.discountType,
    value,
    startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
    endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
  });

  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
    setError(null);
  };

  const save = useMutation({
    mutationFn: () => {
      const problem = validate();
      if (problem) throw new Error(problem);
      const { eventId: _eventId, ...rest } = payload();
      return editing ? promotionsApi.update(editing.id, rest) : promotionsApi.create(payload());
    },
    onSuccess: () => {
      setNotice(editing ? "Đã lưu khuyến mãi." : "Đã tạo khuyến mãi.");
      reset();
      void qc.invalidateQueries({ queryKey: ["admin-promotions"] });
    },
    onError: (err) => setError(err instanceof Error && !("isAxiosError" in err) ? err.message : apiErrorMessage(err, "Không lưu được khuyến mãi.")),
  });

  const toggle = useMutation({
    mutationFn: (p: AdminPromotion) => promotionsApi.update(p.id, { isActive: !p.isActive }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin-promotions"] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => promotionsApi.remove(id),
    onSuccess: () => {
      setConfirmDelete(null);
      void qc.invalidateQueries({ queryKey: ["admin-promotions"] });
    },
  });

  const startEdit = (p: AdminPromotion) => {
    setEditing(p);
    setNotice(null);
    setError(null);
    setForm({
      eventId: p.eventId,
      scope: p.ticketTypeId || p.seatZoneId ? "tier" : "event",
      targetId: p.ticketTypeId ?? p.seatZoneId ?? "",
      name: p.name,
      discountType: p.discountType,
      value: String(Number(p.value)),
      startsAt: toLocalInput(p.startsAt),
      endsAt: toLocalInput(p.endsAt),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const now = Date.now();
  const chosenEvent = editing?.event ?? eventOptions.find((e) => e.id === form.eventId) ?? event;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-ink-800">Khuyến mãi</h2>
        <p className="mt-1 text-sm text-ink-500">
          Giảm giá tự động cho cả sự kiện hoặc một hạng vé — người mua không cần nhập mã. Chỉ có hiệu lực khi sự kiện đang công khai.
        </p>
      </div>

      <form
        className="card space-y-5 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          setNotice(null);
          save.mutate();
        }}
      >
        <h3 className="font-bold text-ink-900">{editing ? `Sửa khuyến mãi "${editing.name}"` : "Tạo khuyến mãi"}</h3>

        <div>
          <label className="label" htmlFor="promo-event">Sự kiện</label>
          {editing ? (
            <p className="text-sm font-semibold text-ink-800">{editing.event.title}</p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input value={eventQuery} onChange={(e) => setEventQuery(e.target.value)} placeholder="Tìm theo tên sự kiện…" className="input sm:w-64" aria-label="Tìm sự kiện" />
              <select id="promo-event" value={form.eventId} onChange={(e) => set({ eventId: e.target.value, scope: "event", targetId: "" })} className="input flex-1">
                <option value="">— Chọn sự kiện —</option>
                {eventOptions.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                    {isPublicEvent(e) ? "" : " (chưa công khai)"}
                  </option>
                ))}
              </select>
            </div>
          )}
          {chosenEvent && !isPublicEvent(chosenEvent) && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Sự kiện này chưa công khai — khuyến mãi được lưu nhưng chỉ giảm giá khi sự kiện được công khai.
            </p>
          )}
        </div>

        {form.eventId && (
          <fieldset>
            <legend className="label">Áp dụng cho</legend>
            <div className="flex flex-wrap gap-2">
              {(["event", "tier"] as const).map((s) => (
                <button
                  type="button"
                  key={s}
                  disabled={s === "tier" && !canTargetTier}
                  aria-pressed={form.scope === s}
                  onClick={() => set({ scope: s, targetId: "" })}
                  className={clsx(
                    "rounded-lg border-2 px-3 py-1.5 text-sm font-semibold disabled:opacity-40",
                    form.scope === s ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-100 text-ink-600 hover:border-ink-200",
                  )}
                >
                  {s === "event" ? "Cả sự kiện" : isSeatMap ? "Một khu vực" : "Một hạng vé"}
                </button>
              ))}
            </div>
            {form.scope === "tier" && (
              <select value={form.targetId} onChange={(e) => set({ targetId: e.target.value })} className="input mt-2 sm:w-96" aria-label={isSeatMap ? "Khu vực" : "Hạng vé"}>
                <option value="">— {isSeatMap ? "Chọn khu vực" : "Chọn hạng vé"} —</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {formatVnd(t.price)}
                  </option>
                ))}
              </select>
            )}
            {form.scope === "tier" && targets.length === 0 && (
              <p className="mt-2 text-sm text-ink-500">{isSeatMap ? "Sự kiện chưa có sơ đồ ghế." : "Sự kiện chưa có hạng vé."}</p>
            )}
          </fieldset>
        )}

        <div>
          <label className="label" htmlFor="promo-name">Tên khuyến mãi</label>
          <input id="promo-name" value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} placeholder="VD: Ưu đãi Giáng sinh" className="input sm:w-96" />
          <p className="mt-1 text-xs text-ink-400">Người mua thấy tên này ở trang sự kiện và trong đơn hàng.</p>
        </div>

        <div>
          <span className="label">Mức giảm</span>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-ink-200 p-0.5" role="group" aria-label="Loại giảm giá">
              {(["PERCENT", "FIXED"] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={form.discountType === t}
                  onClick={() => set({ discountType: t })}
                  className={clsx("rounded-md px-3 py-1 text-sm font-semibold", form.discountType === t ? "bg-ink-900 text-white" : "text-ink-600")}
                >
                  {t === "PERCENT" ? "Theo %" : "Số tiền"}
                </button>
              ))}
            </div>
            <div className="relative">
              <input
                value={form.value}
                onChange={(e) => set({ value: e.target.value.replace(/\D/g, "") })}
                inputMode="numeric"
                aria-label="Mức giảm"
                placeholder={form.discountType === "PERCENT" ? "20" : "50000"}
                className="input w-40 pr-9"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-400">{form.discountType === "PERCENT" ? "%" : "đ"}</span>
            </div>
            {value > 0 && <PromoBadge badge={{ discountType: form.discountType, value }} className="px-2 py-1 text-xs" />}
          </div>
          {sample != null && sampleOff > 0 && (
            <p className="mt-1.5 text-xs text-ink-500">
              Vé {formatVnd(sample)} còn <span className="font-semibold text-ink-800">{formatVnd(sample - sampleOff)}</span>
              {form.discountType === "FIXED" ? " (giảm trên mỗi vé)" : ""}.
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="promo-start">Bắt đầu</label>
            <input id="promo-start" type="datetime-local" value={form.startsAt} onChange={(e) => set({ startsAt: e.target.value })} className="input" />
            <p className="mt-1 text-xs text-ink-400">Để trống: áp dụng ngay.</p>
          </div>
          <div>
            <label className="label" htmlFor="promo-end">Kết thúc</label>
            <input id="promo-end" type="datetime-local" value={form.endsAt} onChange={(e) => set({ endsAt: e.target.value })} className="input" />
            <p className="mt-1 text-xs text-ink-400">Để trống: không giới hạn.</p>
          </div>
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}

        <div className="flex gap-2">
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {save.isPending ? "Đang lưu…" : editing ? "Lưu thay đổi" : "Tạo khuyến mãi"}
          </button>
          {editing && (
            <button type="button" className="btn-secondary" onClick={reset}>
              Hủy sửa
            </button>
          )}
        </div>
      </form>

      <section className="card p-6">
        <h3 className="font-bold text-ink-900">Danh sách khuyến mãi</h3>
        {isLoading ? (
          <p className="mt-3 text-sm text-ink-500">Đang tải…</p>
        ) : !promotions?.length ? (
          <p className="mt-3 text-sm text-ink-500">Chưa có khuyến mãi nào. Tạo khuyến mãi đầu tiên ở trên.</p>
        ) : (
          <ul className="mt-3 divide-y divide-ink-100">
            {promotions.map((p) => {
              const status = statusOf(p, now);
              const scope = p.ticketType ? `Hạng vé ${p.ticketType.name}` : p.seatZone ? `Khu vực ${p.seatZone.name}` : "Cả sự kiện";
              const period = p.startsAt || p.endsAt ? `${p.startsAt ? formatDateTime(p.startsAt) : "Ngay"} → ${p.endsAt ? formatDateTime(p.endsAt) : "không giới hạn"}` : "Không giới hạn thời gian";
              return (
                <li key={p.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
                  <PromoBadge badge={{ discountType: p.discountType, value: Number(p.value) }} className="min-w-[3.25rem] justify-center self-start px-2 py-1 text-xs sm:self-center" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-900">{p.name}</p>
                    <p className="mt-0.5 truncate text-sm text-ink-500">
                      <Link to={`/admin/events/${p.eventId}`} className="font-medium text-ink-700 hover:text-brand-600">
                        {p.event.title}
                      </Link>{" "}
                      · {scope}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-400">{period}</p>
                  </div>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  <div className="flex shrink-0 gap-1.5">
                    {confirmDelete === p.id ? (
                      <>
                        <button type="button" className="btn-danger px-3 py-1.5 text-sm" disabled={remove.isPending} onClick={() => remove.mutate(p.id)}>
                          Xóa
                        </button>
                        <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setConfirmDelete(null)}>
                          Giữ lại
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => startEdit(p)}>
                          Sửa
                        </button>
                        <button type="button" className="btn-ghost px-3 py-1.5 text-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(p)}>
                          {p.isActive ? "Tắt" : "Bật"}
                        </button>
                        <button type="button" className="btn-ghost px-3 py-1.5 text-sm text-red-600" onClick={() => setConfirmDelete(p.id)}>
                          Xóa
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
