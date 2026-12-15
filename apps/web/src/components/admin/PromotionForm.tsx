import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { eventsApi } from "../../api/events";
import { promotionsApi } from "../../api/promotions";
import type { AdminPromotion, DiscountType, EventItem } from "../../api/types";
import { formatVnd } from "../../lib/format";
import { discountOfAmount } from "../../lib/promotions";
import { PromoBadge } from "../events/PromoBadge";

/** ISO -> <input type="datetime-local"> value (local time, minutes). */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Create or edit one promotion of an event — lives on the admin event page (EventPromotionsPanel),
 * so the event is fixed and its tiers / seat-map zones are right there to aim at.
 */
export function PromotionForm({ event, editing, onDone }: { event: EventItem; editing: AdminPromotion | null; onDone: (message: string | null) => void }) {
  const qc = useQueryClient();
  const isSeatMap = event.ticketMode === "SEATMAP";
  const canTargetTier = event.ticketMode !== "FREE_ENTRY";
  const [scope, setScope] = useState<"event" | "tier">(editing && (editing.ticketTypeId || editing.seatZoneId) ? "tier" : "event");
  const [targetId, setTargetId] = useState(editing?.ticketTypeId ?? editing?.seatZoneId ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [discountType, setDiscountType] = useState<DiscountType>(editing?.discountType ?? "PERCENT");
  const [valueText, setValueText] = useState(editing ? String(Number(editing.value)) : "");
  const [startsAt, setStartsAt] = useState(toLocalInput(editing?.startsAt));
  const [endsAt, setEndsAt] = useState(toLocalInput(editing?.endsAt));
  const [error, setError] = useState<string | null>(null);
  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    setError(null);
    setter(v);
  };

  const { data: layout } = useQuery({ queryKey: ["seat-map-layout", event.id], queryFn: () => eventsApi.seatMap.getLayout(event.id), enabled: isSeatMap });
  const targets = useMemo(
    () =>
      isSeatMap
        ? (layout?.zones ?? []).map((z) => ({ id: z.id, name: z.name, price: Number(z.price) }))
        : (event.ticketTypes ?? []).map((t) => ({ id: t.id, name: t.name, price: Number(t.price) })),
    [isSeatMap, layout, event.ticketTypes],
  );
  const target = targets.find((t) => t.id === targetId);
  const value = Number(valueText);
  const sample = target?.price ?? (targets.length ? Math.max(...targets.map((t) => t.price)) : null);
  const sampleOff = sample && value > 0 ? discountOfAmount(discountType, discountType === "PERCENT" ? Math.min(value, 100) : value, sample) : 0;

  const validate = (): string | null => {
    if (scope === "tier" && !targetId) return isSeatMap ? "Chọn khu vực" : "Chọn hạng vé";
    if (name.trim().length < 2 || name.trim().length > 80) return "Tên khuyến mãi từ 2 đến 80 ký tự";
    if (!Number.isInteger(value) || value < 1) return "Mức giảm phải là số nguyên lớn hơn 0";
    if (discountType === "PERCENT" && value > 100) return "Giảm theo % phải từ 1 đến 100";
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) return "Thời gian kết thúc phải sau thời gian bắt đầu";
    return null;
  };

  const save = useMutation({
    mutationFn: () => {
      const problem = validate();
      if (problem) throw new Error(problem);
      const data = {
        ticketTypeId: scope === "tier" && !isSeatMap ? targetId : null,
        seatZoneId: scope === "tier" && isSeatMap ? targetId : null,
        name: name.trim(),
        discountType,
        value,
        startsAt: startsAt ? new Date(startsAt).toISOString() : null,
        endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      };
      return editing ? promotionsApi.update(editing.id, data) : promotionsApi.create({ eventId: event.id, ...data });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin-promotions"] });
      onDone(editing ? "Đã lưu khuyến mãi." : "Đã tạo khuyến mãi.");
    },
    onError: (err) => setError(err instanceof Error && !("isAxiosError" in err) ? err.message : apiErrorMessage(err, "Không lưu được khuyến mãi.")),
  });

  return (
    <form
      className="space-y-4 rounded-xl border border-ink-200 bg-ink-50/50 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        save.mutate();
      }}
    >
      <h4 className="font-bold text-ink-900">{editing ? `Sửa khuyến mãi "${editing.name}"` : "Tạo khuyến mãi"}</h4>

      <fieldset>
        <legend className="label">Áp dụng cho</legend>
        <div className="flex flex-wrap gap-2">
          {(["event", "tier"] as const).map((s) => (
            <button
              type="button"
              key={s}
              disabled={s === "tier" && !canTargetTier}
              aria-pressed={scope === s}
              onClick={() => {
                edit(setScope)(s);
                setTargetId("");
              }}
              className={clsx(
                "rounded-lg border-2 bg-white px-3 py-1.5 text-sm font-semibold disabled:opacity-40",
                scope === s ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-100 text-ink-600 hover:border-ink-200",
              )}
            >
              {s === "event" ? "Cả sự kiện" : isSeatMap ? "Một khu vực" : "Một hạng vé"}
            </button>
          ))}
        </div>
        {scope === "tier" &&
          (targets.length === 0 ? (
            <p className="mt-2 text-sm text-ink-500">{isSeatMap ? "Sự kiện chưa có sơ đồ ghế." : "Sự kiện chưa có hạng vé."}</p>
          ) : (
            <select value={targetId} onChange={(e) => edit(setTargetId)(e.target.value)} className="input mt-2 sm:w-96" aria-label={isSeatMap ? "Khu vực" : "Hạng vé"}>
              <option value="">— {isSeatMap ? "Chọn khu vực" : "Chọn hạng vé"} —</option>
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {formatVnd(t.price)}
                </option>
              ))}
            </select>
          ))}
      </fieldset>

      <div>
        <label className="label" htmlFor="promo-name">Tên khuyến mãi</label>
        <input id="promo-name" value={name} onChange={(e) => edit(setName)(e.target.value)} maxLength={80} placeholder="VD: Ưu đãi Giáng sinh" className="input sm:w-96" />
        <p className="mt-1 text-xs text-ink-400">Người mua thấy tên này ở trang sự kiện và trong đơn hàng.</p>
      </div>

      <div>
        <span className="label">Mức giảm</span>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-ink-200 bg-white p-0.5" role="group" aria-label="Loại giảm giá">
            {(["PERCENT", "FIXED"] as const).map((t) => (
              <button
                type="button"
                key={t}
                aria-pressed={discountType === t}
                onClick={() => edit(setDiscountType)(t)}
                className={clsx("rounded-md px-3 py-1 text-sm font-semibold", discountType === t ? "bg-ink-900 text-white" : "text-ink-600")}
              >
                {t === "PERCENT" ? "Theo %" : "Số tiền"}
              </button>
            ))}
          </div>
          <div className="relative">
            <input
              value={valueText}
              onChange={(e) => edit(setValueText)(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              aria-label="Mức giảm"
              placeholder={discountType === "PERCENT" ? "20" : "50000"}
              className="input w-40 pr-9"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-400">{discountType === "PERCENT" ? "%" : "đ"}</span>
          </div>
          {value > 0 && <PromoBadge badge={{ discountType, value }} className="px-2 py-1 text-xs" />}
        </div>
        {sample != null && sampleOff > 0 && (
          <p className="mt-1.5 text-xs text-ink-500">
            Vé {formatVnd(sample)} còn <span className="font-semibold text-ink-800">{formatVnd(sample - sampleOff)}</span>
            {discountType === "FIXED" ? " (giảm trên mỗi vé)" : ""}.
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="promo-start">Bắt đầu</label>
          <input id="promo-start" type="datetime-local" value={startsAt} onChange={(e) => edit(setStartsAt)(e.target.value)} className="input" />
          <p className="mt-1 text-xs text-ink-400">Để trống: áp dụng ngay.</p>
        </div>
        <div>
          <label className="label" htmlFor="promo-end">Kết thúc</label>
          <input id="promo-end" type="datetime-local" value={endsAt} onChange={(e) => edit(setEndsAt)(e.target.value)} className="input" />
          <p className="mt-1 text-xs text-ink-400">Để trống: không giới hạn.</p>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={save.isPending}>
          {save.isPending ? "Đang lưu…" : editing ? "Lưu thay đổi" : "Tạo khuyến mãi"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => onDone(null)}>
          Hủy
        </button>
      </div>
    </form>
  );
}
