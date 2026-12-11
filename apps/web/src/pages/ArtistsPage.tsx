import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { artistsApi } from "../api/artists";
import { EmptyState } from "../components/ui/EmptyState";
import { PageSpinner } from "../components/ui/Spinner";
import { Pagination } from "../components/ui/Pagination";
import { tr } from "../i18n";

const PAGE_SIZE = 24;

export function ArtistsPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["artists", "directory", page],
    queryFn: () => artistsApi.search({ verified: true, page, limit: PAGE_SIZE }),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl">{tr("Nghệ sĩ nổi bật")}</h1>
      <p className="mt-1 text-sm text-ink-500">{tr("Các nghệ sĩ đã được xác minh trên EventPass.")}</p>

      {isLoading ? (
        <PageSpinner />
      ) : data?.data.length === 0 ? (
        <div className="mt-8">
          <EmptyState title={tr("Chưa có nghệ sĩ nào được xác minh")} description={tr("Quay lại sau nhé.")} />
        </div>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-3 gap-6 sm:grid-cols-4 lg:grid-cols-6">
            {data?.data.map((a) => (
              <Link key={a.id} to={`/artists/${a.id}`} className="flex flex-col items-center gap-2 text-center">
                <div className="relative">
                  {a.avatarUrl ? (
                    <img src={a.avatarUrl} alt={a.name} className="h-20 w-20 rounded-full object-cover ring-2 ring-brand-300" />
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-ink-800 text-2xl font-bold text-white ring-2 ring-brand-300">
                      {a.name[0]?.toUpperCase()}
                    </div>
                  )}
                </div>
                <p className="line-clamp-2 text-sm font-semibold text-ink-800">{a.name}</p>
              </Link>
            ))}
          </div>

          <Pagination page={page} pages={totalPages} onChange={setPage} className="mt-8" />
        </>
      )}
    </div>
  );
}
