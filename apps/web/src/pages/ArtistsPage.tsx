import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { artistsApi } from "../api/artists";
import { EmptyState } from "../components/ui/EmptyState";
import { PageSpinner } from "../components/ui/Spinner";
import { Pagination } from "../components/ui/Pagination";
import { tr } from "../i18n";
import { SectionTitle } from "../components/ui/SectionTitle";
import { DirectorySearch, useDirectoryQuery } from "../components/ui/DirectorySearch";
import { VerifiedMark } from "../components/ui/VerifiedMark";

const PAGE_SIZE = 24;

export function ArtistsPage() {
  const [q, setQ] = useDirectoryQuery();
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["artists", "directory", q, page],
    queryFn: () => artistsApi.search({ verified: true, q: q || undefined, page, limit: PAGE_SIZE }),
    // Keep the current cards while a new name is typed, instead of flashing the spinner.
    placeholderData: keepPreviousData,
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="container-page py-10">
      <SectionTitle as="h1">{tr("Nghệ sĩ nổi bật")}</SectionTitle>
      <DirectorySearch
        value={q}
        onChange={(next) => {
          setQ(next);
          setPage(1);
        }}
        placeholder={tr("Nhập tên nghệ sĩ")}
      />

      {isLoading ? (
        <PageSpinner />
      ) : data?.data.length === 0 ? (
        <div className="mt-8">
          {q ? (
            <EmptyState title={tr("Không tìm thấy nghệ sĩ phù hợp")} description={tr("Thử tìm bằng tên khác.")} />
          ) : (
            <EmptyState title={tr("Chưa có nghệ sĩ nào được xác minh")} description={tr("Quay lại sau nhé.")} />
          )}
        </div>
      ) : (
        <>
          {/* Two columns of artist cards: avatar on the left, name + verified mark + bio beside it; the whole card opens the artist page. */}
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {data?.data.map((a) => (
              <Link
                key={a.id}
                to={`/artists/${a.id}`}
                className="group flex items-center gap-5 rounded-2xl bg-white p-4 ring-1 ring-ink-100 transition-shadow hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {a.avatarUrl ? (
                  <img src={a.avatarUrl} alt="" className="h-24 w-24 shrink-0 rounded-full object-cover" />
                ) : (
                  <div aria-hidden className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-ink-800 text-3xl font-bold text-white">
                    {a.name[0]?.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-bold text-ink-900">
                    <span className="truncate">{a.name}</span>
                    {a.isVerified && <VerifiedMark />}
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-ink-500">{a.bio?.trim() || tr("Nghệ sĩ chưa cập nhật giới thiệu.")}</p>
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
