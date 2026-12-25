import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { adminApi } from "../../api/admin";
import { AddAccountForm } from "../../components/admin/AddAccountForm";
import type { Role } from "../../api/types";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner } from "../../components/ui/Spinner";
import { formatDateTime } from "../../lib/format";
import { Pagination } from "../../components/ui/Pagination";
import { ExportCsvButton } from "../../components/organizer/ExportCsvButton";
import { fetchAllPages } from "../../lib/csv";
import { exportUsersCsv } from "../../lib/exports";

const ROLE_LABEL: Record<Role, string> = { CUSTOMER: "Khách hàng", ORGANIZER: "Ban tổ chức", ADMIN: "Quản trị", CHECKER: "Người soát vé" };
const TABS: { value: Role; label: string }[] = [
  { value: "CUSTOMER", label: "Khách hàng" },
  { value: "ORGANIZER", label: "Ban tổ chức" },
  { value: "ADMIN", label: "Quản trị" },
  { value: "CHECKER", label: "Người soát vé" },
];
const PAGE_SIZE = 25;

export function AdminUsersPage() {
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useState<Role>("CUSTOMER");
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "users", roleFilter, q, page],
    queryFn: () => adminApi.users({ page, limit: PAGE_SIZE, role: roleFilter, q: q || undefined }),
  });

  const lockMutation = useMutation({
    mutationFn: ({ id, isLocked }: { id: string; isLocked: boolean }) => adminApi.lockUser(id, isLocked),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });

  const users = Array.isArray(data) ? data : (data?.data ?? []);
  const total = Array.isArray(data) ? data.length : (data?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Người dùng</h1>
        {/* Every page of the current filter (role tab + search). */}
        <ExportCsvButton
          onExport={async () =>
            exportUsersCsv(await fetchAllPages((p, limit) => adminApi.users({ page: p, limit, role: roleFilter, q: q || undefined })))
          }
        />
      </div>

      <div className="segmented">
        {TABS.map((t) => (
          <button
            key={t.label}
            onClick={() => {
              setRoleFilter(t.value);
              setPage(1);
            }}
            className={`segment ${roleFilter === t.value ? "segment-active" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Keyed by the tab: switching drops a half-filled form of another kind. */}
      <AddAccountForm key={roleFilter} role={roleFilter} onCreated={() => qc.invalidateQueries({ queryKey: ["admin"] })} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQ(input.trim());
          setPage(1);
        }}
        className="flex max-w-xl gap-2"
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Tìm theo email, tên, số điện thoại..." className="input" />
        <button type="submit" className="btn-secondary shrink-0">
          Tìm
        </button>
      </form>

      {isLoading ? (
        <PageSpinner />
      ) : users.length === 0 ? (
        <EmptyState title="Không tìm thấy người dùng nào" />
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Người dùng</th>
                <th>Vai trò</th>
                <th>Ngày tham gia</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Link to={`/admin/users/${u.id}`} className="font-semibold text-ink-800 hover:text-brand-600">
                      {u.fullName}
                    </Link>
                    <p className="text-xs text-ink-400">
                      {u.email}
                      {u.phone ? ` · ${u.phone}` : ""}
                    </p>
                  </td>
                  <td>
                    {ROLE_LABEL[u.role]}
                  </td>
                  <td className="whitespace-nowrap text-ink-500">{formatDateTime(u.createdAt)}</td>
                  <td>
                    <StatusBadge tone={u.isLocked ? "danger" : "success"}>{u.isLocked ? "Đã khóa" : "Hoạt động"}</StatusBadge>
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <Link to={`/admin/users/${u.id}`} className="text-brand-600 hover:underline">
                      Chi tiết
                    </Link>
                    {u.role !== "ADMIN" && (
                      <button
                        onClick={() => {
                          if (u.isLocked || confirm(`Khóa tài khoản ${u.email}? Người dùng sẽ không đăng nhập được.`)) {
                            lockMutation.mutate({ id: u.id, isLocked: !u.isLocked });
                          }
                        }}
                        className="ml-3 text-ink-500 hover:underline"
                      >
                        {u.isLocked ? "Mở khóa" : "Khóa"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={page} pages={totalPages} onChange={setPage} />
    </div>
  );
}
