import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { organizersApi } from "../api/organizers";
import { EmptyState } from "../components/ui/EmptyState";
import { PageSpinner } from "../components/ui/Spinner";
import { Pagination } from "../components/ui/Pagination";
import { SectionTitle } from "../components/ui/SectionTitle";
import { DirectorySearch, useDirectoryQuery } from "../components/ui/DirectorySearch";
import { VerifiedMark } from "../components/ui/VerifiedMark";
import { plainText } from "../lib/plainText";
import { AREA, ORGANIZATION_URL } from "../lib/area";
import { tr } from "../i18n";

const PAGE_SIZE = 24;

/** Public organizer directory — same layout as the artists page (ArtistsPage); each card opens the organizer page. */
export function OrganizersPage() {
  const [q, setQ] = useDirectoryQuery();
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["organizers", "directory", q, page],
    queryFn: () => organizersApi.list({ q: q || undefined, page, limit: PAGE_SIZE }),
    // Keep the current cards while a new name is typed, instead of flashing the spinner.
    placeholderData: keepPreviousData,
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionTitle as="h1">{tr("Nhà tổ chức")}</SectionTitle>
        {/* Buyers' site only: an invitation to sell their own events, to the organizer site's sign-up (its own origin). */}
        {AREA === "customer" && (
          <a href={`${ORGANIZATION_URL}/register`} className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 shrink-0">
              <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M12 5v14M5 12h14" />
            </svg>
            {tr("Trở thành nhà tổ chức và bán sự kiện của riêng bạn")}
          </a>
        )}
      </div>
      <DirectorySearch
        value={q}
        onChange={(next) => {
          setQ(next);
          setPage(1);
        }}
        placeholder={tr("Nhập tên nhà tổ chức")}
      />

      {isLoading ? (
        <PageSpinner />
      ) : !data || data.data.length === 0 ? (
        <div className="mt-8">
          {q ? (
            <EmptyState title={tr("Không tìm thấy nhà tổ chức phù hợp")} description={tr("Thử tìm bằng tên khác.")} />
          ) : (
            <EmptyState title={tr("Chưa có nhà tổ chức nào được xác minh")} description={tr("Quay lại sau nhé.")} />
          )}
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {data.data.map((o) => (
              <Link
                key={o.id}
                to={`/organizers/${o.id}`}
                className="group flex items-center gap-5 rounded-2xl bg-white p-4 ring-1 ring-ink-100 transition-shadow hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {o.avatarUrl ? (
                  <img src={o.avatarUrl} alt="" className="h-24 w-24 shrink-0 rounded-full object-cover" />
                ) : (
                  <div aria-hidden className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-ink-800 text-3xl font-bold text-white">
                    {o.fullName[0]?.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-bold text-ink-900">
                    <span className="truncate">{o.fullName}</span>
                    {o.isOrganizerVerified && <VerifiedMark />}
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-ink-500">
                    {plainText(o.organizerDescription) || tr("Nhà tổ chức chưa cập nhật giới thiệu.")}
                  </p>
                </div>
              </Link>
            ))}
          </div>

          <Pagination page={page} pages={totalPages} onChange={setPage} className="mt-8" />
        </>
      )}
    </div>
  );
}
