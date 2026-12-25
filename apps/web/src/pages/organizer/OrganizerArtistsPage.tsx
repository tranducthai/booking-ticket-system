import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { artistsApi } from "../../api/artists";
import { apiErrorMessage } from "../../api/client";
import type { MyArtist } from "../../api/types";
import { ArtistFields, artistFormError, artistPayload, EMPTY_ARTIST, type ArtistFormValue } from "../../components/artists/ArtistForm";
import { ArtistStatusFilter, type ArtistStatusFilterValue } from "../../components/artists/ArtistStatusFilter";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner } from "../../components/ui/Spinner";
import { check } from "../../lib/validation";
import { Link, useNavigate } from "react-router-dom";
import { formatDate } from "../../lib/format";
import { ExportCsvButton } from "../../components/organizer/ExportCsvButton";
import { exportArtistsCsv } from "../../lib/exports";

/**
 * "Quản lý nghệ sĩ": the artists an organizer created or uses in their
 * events. They can add new ones (full profile) and delete the ones they
 * manage; changes to a profile go through an admin.
 */
export function OrganizerArtistsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["artists", "mine"], queryFn: () => artistsApi.mine() });
  const [creating, setCreating] = useState<ArtistFormValue | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ArtistStatusFilterValue>("ALL");
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => {
      check(artistFormError(creating!));
      return artistsApi.create(artistPayload(creating!));
    },
    onSuccess: () => {
      setCreating(null);
      setError(null);
      void qc.invalidateQueries({ queryKey: ["artists"] });
    },
    onError: (err) => setError(apiErrorMessage(err, "Không thể tạo nghệ sĩ.")),
  });

  const term = q.trim().toLowerCase();
  const list = (data ?? []).filter((a) => (status === "ALL" || a.status === status) && (!term || a.name.toLowerCase().includes(term)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Nghệ sĩ</h1>
        <div className="flex gap-2">
          {/* The list as filtered on screen (status + search). */}
          {list.length > 0 && <ExportCsvButton onExport={() => exportArtistsCsv(list)} />}
          {!creating && (
            <button onClick={() => setCreating({ ...EMPTY_ARTIST })} className="btn-primary">
              + Tạo nghệ sĩ mới
            </button>
          )}
        </div>
      </div>

      {creating && (
        <div className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <p className="font-bold text-ink-800">Tạo nghệ sĩ mới</p>
            <button onClick={() => setCreating(null)} className="text-sm text-ink-500 hover:text-ink-800">
              Huỷ
            </button>
          </div>
          <ArtistFields value={creating} onChange={setCreating} />
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
          <p className="mt-4 text-xs text-ink-500">Yêu cầu được gửi tới quản trị viên. Sau khi được duyệt, nghệ sĩ hiện công khai và bạn thêm được vào sự kiện của mình.</p>
          <button onClick={() => create.mutate()} disabled={create.isPending} className="btn-primary mt-4">
            {create.isPending ? "Đang gửi..." : "Gửi yêu cầu tạo nghệ sĩ"}
          </button>
        </div>
      )}

      {(data?.length ?? 0) > 0 && <ArtistStatusFilter value={status} onChange={setStatus} />}

      {(data?.length ?? 0) > 4 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm nghệ sĩ" className="input max-w-xs" />}

      {isLoading ? (
        <PageSpinner />
      ) : (data?.length ?? 0) === 0 ? (
        <EmptyState title="Chưa có nghệ sĩ nào" description="Tạo nghệ sĩ để thêm vào lineup sự kiện của bạn." />
      ) : (
        <div className="table-card">
          <table className="data-table min-w-[720px]">
            <thead>
              <tr>
                <th className="w-24">Ảnh</th>
                <th>Tên nghệ sĩ</th>
                <th>Sự kiện đang được gán</th>
                <th>Thẻ đang hoạt động</th>
                <th>Ngày tạo</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <ArtistRow key={a.id} artist={a} />
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="py-10 text-center text-sm text-ink-400">Không có nghệ sĩ nào.</p>}
        </div>
      )}
    </div>
  );
}

/** One artist: the whole row opens the artist. */
function ArtistRow({ artist: a }: { artist: MyArtist }) {
  const navigate = useNavigate();
  const to = `/organization/artists/${a.id}`;
  // Why "Xóa" is off (event-service checks the same, and also counts a renewal that hasn't started).
  const reasons = [a.activeCards ? `còn ${a.activeCards} thẻ đang hiệu lực` : null, a.assignedEventCount ? `đang được gán vào ${a.assignedEventCount} sự kiện` : null].filter(Boolean);
  const blocked = reasons.length > 0 ? `Không xoá được: ${reasons.join(" và ")}` : null;
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: ["artists"] });
  const remove = useMutation({
    mutationFn: () => artistsApi.remove(a.id),
    onSuccess: refresh,
    onError: (err) => alert(apiErrorMessage(err, "Không thể xoá nghệ sĩ.")),
  });
  return (
    <>
      <tr onClick={() => navigate(to)} className="cursor-pointer">
        <td>
          {a.avatarUrl ? (
            <img src={a.avatarUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink-800 text-sm font-bold text-white">{a.name[0]?.toUpperCase()}</span>
          )}
        </td>
        <td>
          <div className="flex flex-wrap items-center gap-2">
            {/* A real link too, for the keyboard and "open in new tab". */}
            <Link to={to} onClick={(e) => e.stopPropagation()} className="font-semibold text-ink-900 hover:text-brand-600">
              {a.name}
            </Link>
            {/* Approved is the normal case — only the other states are worth a label. */}
            {a.status === "REJECTED" ? <StatusBadge tone="danger">Bị từ chối</StatusBadge> : a.status === "PENDING" ? <StatusBadge tone="warning">Chờ duyệt</StatusBadge> : null}
          </div>
          {a.status === "REJECTED" && <p className="mt-1 text-xs text-red-600">Lý do từ chối: {a.rejectedReason}</p>}
        </td>
        <td className="font-semibold text-ink-900">{a.assignedEventCount ?? 0}</td>
        <td className="font-semibold text-ink-900">{a.activeCards === null ? "—" : a.activeCards.toLocaleString("vi-VN")}</td>
        <td className="whitespace-nowrap">{formatDate(a.createdAt)}</td>
        <td className="whitespace-nowrap text-right">
          {/* The row opens the artist — the buttons mustn't. */}
          <span className="inline-flex items-center gap-4" onClick={(e) => e.stopPropagation()}>
            {/* Only for artists this organizer manages (an artist of someone else's has no card figures either). */}
            {a.activeCards !== null && (
              <>
                <button
                  onClick={() => confirm(`Xoá nghệ sĩ "${a.name}"? Không khôi phục được.`) && remove.mutate()}
                  disabled={remove.isPending || blocked !== null}
                  title={blocked ?? undefined}
                  className="font-semibold text-red-600 hover:underline disabled:cursor-not-allowed disabled:text-ink-300 disabled:no-underline"
                >
                  Xóa
                </button>
              </>
            )}
          </span>
        </td>
      </tr>
    </>
  );
}
