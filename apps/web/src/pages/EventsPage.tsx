import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { eventsApi } from "../api/events";
import { CategoryChips } from "../components/events/CategoryChips";
import { EventCard, EventCardSkeleton } from "../components/events/EventCard";
import { EventFilters, type Filters } from "../components/events/EventFilters";
import { EmptyState } from "../components/ui/EmptyState";
import { useFavorites } from "../hooks/useFavorites";
import { notEndedFrom } from "../lib/notEnded";
import { tr } from "../i18n";

export function EventsPage() {
  const [params, setParams] = useSearchParams();
  const keyword = params.get("keyword") ?? "";
  const categorySlug = params.get("category") ?? undefined;
  const filters: Filters = {
    dateFrom: params.get("tu-ngay") ?? "",
    dateTo: params.get("den-ngay") ?? "",
    area: params.get("khu-vuc") ?? "",
    province: params.get("province") ?? "",
    free: params.get("mien-phi") === "1",
    // Digits only: the address bar can hold anything.
    minPrice: (params.get("gia-tu") ?? "").replace(/D/g, ""),
    maxPrice: (params.get("gia-den") ?? "").replace(/D/g, ""),
    category: categorySlug ?? "",
  };
  const { dateFrom, dateTo, area, province, free, minPrice, maxPrice } = filters;
  const [keywordInput, setKeywordInput] = useState(keyword);

  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: eventsApi.categories });
  const activeCategory = categories?.find((c) => c.slug === categorySlug);

  const { data, isLoading } = useQuery({
    queryKey: ["events", "search", keyword, activeCategory?.id, area, province, free, minPrice, maxPrice, dateFrom, dateTo],
    queryFn: () =>
      eventsApi.search({
        keyword: keyword || undefined,
        categoryId: activeCategory?.id,
        location: area || undefined,
        province: province || undefined,
        minPrice: !free && minPrice ? Number(minPrice) : undefined,
        maxPrice: free ? 0 : maxPrice ? Number(maxPrice) : undefined,
        // Whole days: "Đến ngày" includes the events starting during that day.
        startDateFrom: dateFrom ? new Date(`${dateFrom}T00:00:00`).toISOString() : undefined,
        startDateTo: dateTo ? new Date(`${dateTo}T23:59:59`).toISOString() : undefined,
        endDateFrom: notEndedFrom(),
        limit: 24,
      }),
  });

  const favorites = useFavorites(useMemo(() => data?.data.map((e) => e.id) ?? [], [data]));

  function applyFilters(next: Filters) {
    const url = new URLSearchParams(params);
    const set = (key: string, value: string) => (value ? url.set(key, value) : url.delete(key));
    set("tu-ngay", next.dateFrom);
    set("den-ngay", next.dateTo);
    set("khu-vuc", next.area);
    set("province", next.province);
    set("mien-phi", next.free ? "1" : "");
    set("gia-tu", next.free ? "" : next.minPrice);
    set("gia-den", next.free ? "" : next.maxPrice);
    set("category", next.category);
    setParams(url);
  }

  const title = useMemo(() => {
    if (keyword) return tr("Kết quả cho \"{{keyword}}\"", { keyword: keyword });
    if (activeCategory) return activeCategory.name;
    return tr("Tất cả sự kiện");
  }, [keyword, activeCategory]);

  function selectCategory(slug?: string) {
    const next = new URLSearchParams(params);
    if (slug) next.set("category", slug);
    else next.delete("category");
    setParams(next);
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams(params);
    if (keywordInput.trim()) next.set("keyword", keywordInput.trim());
    else next.delete("keyword");
    setParams(next);
  }

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl">{tr("Khám phá sự kiện")}</h1>

      <form onSubmit={submitSearch} className="mt-5 max-w-lg sm:hidden">
        <input value={keywordInput} onChange={(e) => setKeywordInput(e.target.value)} placeholder={tr("Tìm sự kiện...")} className="input" />
      </form>

      {/* Categories on the left, the two filter blocks on the same line. */}
      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <CategoryChips categories={categories ?? []} active={categorySlug} onSelect={selectCategory} />
        </div>
        <EventFilters value={filters} categories={categories ?? []} onApply={applyFilters} />
      </div>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-bold text-ink-700">{title}</h2>
        {data && (
          <span className="text-sm text-ink-400">
            {data.data.length}{" "}{tr("sự kiện")}{data.hasMore ? "+" : ""}
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => <EventCardSkeleton key={i} />)
          : data?.data.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                favorited={favorites.enabled ? favorites.isFavorited(e.id) : undefined}
                onToggleFavorite={favorites.enabled ? () => favorites.toggle(e.id) : undefined}
              />
            ))}
      </div>

      {!isLoading && data?.data.length === 0 && (
        <div className="mt-8">
          <EmptyState title={tr("Không tìm thấy sự kiện phù hợp")} description={tr("Thử một từ khóa hoặc danh mục khác.")} />
        </div>
      )}
    </div>
  );
}
