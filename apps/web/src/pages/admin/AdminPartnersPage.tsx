import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { check, digitsOnly, normalizePhone, rules } from "../../lib/validation";
import { Fragment, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { adminApi, fetchOrganizers } from "../../api/admin";
import { apiErrorMessage } from "../../api/client";
import { eventsApi } from "../../api/events";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner } from "../../components/ui/Spinner";
import { formatDateTime } from "../../lib/format";

const EMPTY = { fullName: "", email: "", phone: "" };

/**
 * Partners = organizer accounts. The list adds what an admin actually needs
 * to manage them: how many events each runs (and how many are on sale),
 * quick links to create/see their events, and inviting a new partner by email
 * (their account is created when they set a password from the link).
 */
export function AdminPartnersPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [invitedEmail, setInvitedEmail] = useState<string | null>(null);

  const { data: organizers, isLoading } = useQuery({ queryKey: ["admin", "organizers"], queryFn: fetchOrganizers });
  // Event counts per organizer — one page of up to 100 events is plenty at this scale.
  const { data: events } = useQuery({ queryKey: ["admin", "events", "all-for-partners"], queryFn: () => eventsApi.adminList({ limit: 100 }) });
  const stats = new Map<string, { total: number; live: number }>();
  for (const e of events?.data ?? []) {
    const s = stats.get(e.organizerId) ?? { total: 0, live: 0 };
    s.total++;
    if (e.status === "PUBLISHED") s.live++;
    stats.set(e.organizerId, s);
  }

  const createMutation = useMutation({
    mutationFn: () => {
      check(
        rules.length(form.fullName, "Tên đối tác", 2, 120),
        rules.email(form.email),
        rules.phone(form.phone),
      );
      return adminApi.invitePartner({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: normalizePhone(form.phone) || undefined,
      });
    },
    onSuccess: (res) => {
      setInvitedEmail(res.email);
      setForm(EMPTY);
      setAdding(false);
    },
    onError: (err) => setError(apiErrorMessage(err, "Không thể gửi lời mời.")),
  });
  const lockMutation = useMutation({
    mutationFn: ({ id, isLocked }: { id: string; isLocked: boolean }) => adminApi.lockUser(id, isLocked),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "organizers"] }),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    createMutation.mutate();
  }

  const term = q.trim().toLowerCase();
  const list = (organizers ?? []).filter((o) => !term || o.fullName.toLowerCase().includes(term) || o.email.toLowerCase().includes(term));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl">Đối tác (ban tổ chức)</h1>
          <p className="mt-1 text-sm text-ink-500">Các đơn vị tổ chức sự kiện bán vé trên hệ thống.</p>
        </div>
        <button onClick={() => setAdding((v) => !v)} className="btn-primary">
          {adding ? "Đóng" : "+ Thêm đối tác"}
        </button>
      </div>

      {invitedEmail && (
        <div className="card border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          Đã gửi email mời tới <strong>{invitedEmail}</strong>.
          <button onClick={() => setInvitedEmail(null)} className="ml-3 text-xs font-semibold underline">
            Ẩn đi
          </button>
        </div>
      )}

      {adding && (
        <form onSubmit={onSubmit} className="card grid gap-4 p-6 sm:grid-cols-2">
          <div>
            <label className="label">Tên đơn vị / thương hiệu</label>
            <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input" placeholder="VD: VNStage Live" />
          </div>
          <div>
            <label className="label">Email</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" />
          </div>
          <div>
            <label className="label">Số điện thoại (không bắt buộc)</label>
            <input
              type="tel"
              inputMode="tel"
              maxLength={12}
              placeholder="VD: 0912345678"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: digitsOnly(e.target.value, true) })}
              className="input"
            />
          </div>
          {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
          <p className="text-xs text-ink-500 sm:col-span-2">Đối tác nhận email, tự đặt mật khẩu rồi tài khoản ban tổ chức mới được tạo.</p>
          <div className="sm:col-span-2">
            <button type="submit" disabled={createMutation.isPending} className="btn-primary">
              {createMutation.isPending ? "Đang gửi..." : "Gửi lời mời"}
            </button>
          </div>
        </form>
      )}

      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên hoặc email..." className="input max-w-md" />

      {isLoading ? (
        <PageSpinner />
      ) : list.length === 0 ? (
        <EmptyState title="Chưa có đối tác nào" />
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Đối tác</th>
                <th>Sự kiện</th>
                <th>Tham gia</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const s = stats.get(o.id) ?? { total: 0, live: 0 };
                return (
                  <Fragment key={o.id}>
                  <tr>
                    <td>
                      <div className="flex items-center gap-3">
                        {o.avatarUrl ? (
                          <img src={o.avatarUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
                        ) : (
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-800 text-sm font-bold text-white">
                            {o.fullName[0]?.toUpperCase()}
                          </span>
                        )}
                        <div>
                          <p className="font-semibold text-ink-900">
                            {o.fullName} {o.isOrganizerVerified && <span className="text-emerald-500">✓</span>}
                          </p>
                          <p className="text-xs text-ink-400">
                            {o.email}
                            {o.phone ? ` · ${o.phone}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Link to={`/admin/events?partner=${o.id}`} className="font-semibold text-ink-800 hover:text-brand-600">
                        {s.total} sự kiện
                      </Link>
                      <p className="text-xs text-ink-400">{s.live} đang bán</p>
                    </td>
                    <td className="whitespace-nowrap text-ink-500">{formatDateTime(o.createdAt)}</td>
                    <td>
                      <StatusBadge tone={o.isLocked ? "danger" : "success"}>{o.isLocked ? "Đã khóa" : "Hoạt động"}</StatusBadge>
                      {!o.isOrganizerVerified && (
                        <span className="ml-1">
                          <StatusBadge tone="warning">Chưa xác minh</StatusBadge>
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <button
                        onClick={() => {
                          if (o.isLocked || confirm(`Khóa tài khoản ${o.fullName}? Đối tác sẽ không đăng nhập được.`)) {
                            lockMutation.mutate({ id: o.id, isLocked: !o.isLocked });
                          }
                        }}
                        className="text-ink-500 hover:underline"
                      >
                        {o.isLocked ? "Mở khóa" : "Khóa"}
                      </button>
                    </td>
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
