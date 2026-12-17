import { useQuery } from "@tanstack/react-query";
import { favoritesApi } from "../api/events";
import { AccountLayout } from "../components/account/AccountLayout";
import { EventCard, EventCardSkeleton } from "../components/events/EventCard";
import { EmptyState } from "../components/ui/EmptyState";
import { useFavorites } from "../hooks/useFavorites";
import { tr } from "../i18n";

export function FavoritesPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["favorites", "mine"],
    queryFn: () => favoritesApi.mine({ limit: 50 }),
  });
  const favorites = useFavorites(data?.data.map((e) => e.id) ?? []);

  return (
    <AccountLayout title={tr("Sự kiện yêu thích")} crumbs={[{ label: tr("Sự kiện yêu thích") }]}>

      {isLoading ? (
        <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <EventCardSkeleton key={i} />
          ))}
        </div>
      ) : data?.data.length === 0 ? (
        <div className="mt-8">
          <EmptyState title={tr("Chưa lưu sự kiện nào")} />
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data?.data.map((e) => (
            <EventCard key={e.id} event={e} favorited={favorites.isFavorited(e.id)} onToggleFavorite={() => favorites.toggle(e.id)} />
          ))}
        </div>
      )}
    </AccountLayout>
  );
}
