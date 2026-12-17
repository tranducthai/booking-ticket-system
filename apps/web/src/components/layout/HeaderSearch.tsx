import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { eventsApi } from "../../api/events";
import { artistsApi } from "../../api/artists";
import { organizersApi } from "../../api/organizers";
import { fold } from "../../lib/fold";
import { notEndedFrom } from "../../lib/notEnded";
import { tr, currentLocale } from "../../i18n";

const SUGGEST_LIMIT = 5;

/**
 * Header search box with live suggestions: typing queries events (title keyword),
 * artists and organizers (name) in parallel, and matches categories by name
 * (accents optional) from the cached category list; Enter
 * (or "Xem tất cả kết quả") falls back to the full /events?keyword= results page.
 */
export function HeaderSearch() {
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(keyword.trim()), 250);
    return () => clearTimeout(t);
  }, [keyword]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const enabled = debounced.length >= 1;
  const { data: events, isFetching: loadingEvents } = useQuery({
    queryKey: ["suggest", "events", debounced],
    // Same rule as the results page (EventsPage): ended events are not suggested — otherwise a
    // suggestion leads to "Xem tất cả kết quả" with 0 results.
    queryFn: () => eventsApi.search({ keyword: debounced, endDateFrom: notEndedFrom(), limit: SUGGEST_LIMIT }),
    enabled,
    staleTime: 30_000,
  });
  const { data: artists, isFetching: loadingArtists } = useQuery({
    queryKey: ["suggest", "artists", debounced],
    queryFn: () => artistsApi.search({ q: debounced, verified: true, limit: SUGGEST_LIMIT }),
    enabled,
    staleTime: 30_000,
  });

  const { data: organizers, isFetching: loadingOrganizers } = useQuery({
    queryKey: ["suggest", "organizers", debounced],
    queryFn: () => organizersApi.list({ q: debounced, limit: SUGGEST_LIMIT }),
    enabled,
    staleTime: 30_000,
  });
  // Same cached list the category bar uses — filtered here, no extra request per keystroke.
  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: eventsApi.categories, staleTime: 5 * 60_000 });

  const eventList = events?.data ?? [];
  const artistList = artists?.data ?? [];
  const organizerList = organizers?.data ?? [];
  const needle = fold(debounced);
  const categoryList = enabled
    ? (categories ?? []).filter((c) => fold(c.name).includes(needle) || fold(tr(c.name)).includes(needle))
    : [];
  const nothing = eventList.length === 0 && artistList.length === 0 && organizerList.length === 0 && categoryList.length === 0;
  const loading = loadingEvents || loadingArtists || loadingOrganizers || debounced !== keyword.trim();
  const showPanel = open && keyword.trim().length > 0;

  function close() {
    setOpen(false);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    close();
    navigate(keyword.trim() ? `/events?keyword=${encodeURIComponent(keyword.trim())}` : "/events");
  }

  return (
    <div ref={boxRef} className="relative hidden max-w-md flex-1 sm:block">
      <form onSubmit={onSubmit}>
        <div className="relative">
          <svg viewBox="0 0 24 24" fill="none" className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-ink-400">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
            <path d="m20 20-3-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => e.key === "Escape" && close()}
            placeholder={tr("Tìm sự kiện, nghệ sĩ, nhà tổ chức...")}
            className="input rounded-full bg-white pl-10 shadow-sm ring-ink-200"
            autoComplete="off"
          />
        </div>
      </form>

      {showPanel && (
        <div className="absolute left-0 right-0 top-12 z-40 max-h-[70vh] overflow-y-auto rounded-2xl border border-ink-100 bg-white p-2 shadow-card">
          {loading && nothing ? (
            <p className="px-3 py-3 text-sm text-ink-500">{tr("Đang tìm…")}</p>
          ) : nothing ? (
            <p className="px-3 py-3 text-sm text-ink-500">{tr("Không tìm thấy kết quả cho “")}{debounced}”.</p>
          ) : (
            <>
              {categoryList.length > 0 && (
                <section>
                  <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-ink-400">{tr("Danh mục")}</p>
                  <div className="flex flex-wrap gap-2 px-3 py-1.5">
                    {categoryList.map((c) => (
                      <Link
                        key={c.id}
                        to={`/events?category=${c.slug}`}
                        onClick={close}
                        className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-ink-700 ring-1 ring-inset ring-ink-200 hover:text-night-900 hover:ring-ink-400"
                      >
                        {tr(c.name)}
                      </Link>
                    ))}
                  </div>
                </section>
              )}
              {artistList.length > 0 && (
                <section>
                  <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-ink-400">{tr("Nghệ sĩ")}</p>
                  {artistList.map((a) => (
                    <Link
                      key={a.id}
                      to={`/artists/${a.id}`}
                      onClick={close}
                      className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-ink-50"
                    >
                      {a.avatarUrl ? (
                        <img src={a.avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-800 text-sm font-bold text-white">
                          {a.name[0]?.toUpperCase()}
                        </span>
                      )}
                      <span className="truncate text-sm font-semibold text-ink-800">{a.name}</span>
                    </Link>
                  ))}
                </section>
              )}
              {organizerList.length > 0 && (
                <section>
                  <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-ink-400">{tr("Nhà tổ chức")}</p>
                  {organizerList.map((o) => (
                    <Link
                      key={o.id}
                      to={`/organizers/${o.id}`}
                      onClick={close}
                      className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-ink-50"
                    >
                      {o.avatarUrl ? (
                        <img src={o.avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-800 text-sm font-bold text-white">
                          {o.fullName[0]?.toUpperCase()}
                        </span>
                      )}
                      <span className="truncate text-sm font-semibold text-ink-800">{o.fullName}</span>
                    </Link>
                  ))}
                </section>
              )}
              {eventList.length > 0 && (
                <section>
                  <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-ink-400">{tr("Sự kiện")}</p>
                  {eventList.map((ev) => (
                    <Link
                      key={ev.id}
                      to={`/events/${ev.id}`}
                      onClick={close}
                      className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-ink-50"
                    >
                      {ev.posterUrl || ev.bannerUrl ? (
                        <img src={(ev.posterUrl || ev.bannerUrl) as string} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <span className="h-10 w-10 shrink-0 rounded-lg bg-ink-100" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink-800">{ev.title}</span>
                        <span className="block truncate text-xs text-ink-500">
                          {new Date(ev.startTime).toLocaleDateString(currentLocale())}
                          {ev.venueName ? ` · ${ev.venueName}` : ""}
                        </span>
                      </span>
                    </Link>
                  ))}
                </section>
              )}
            </>
          )}
          <Link
            to={`/events?keyword=${encodeURIComponent(keyword.trim())}`}
            onClick={close}
            className="mt-1 block rounded-xl border-t border-ink-100 px-3 py-2.5 text-sm font-semibold text-brand-600 hover:bg-brand-50"
          >
            {tr("Xem tất cả kết quả cho “")}{keyword.trim()}” →
          </Link>
        </div>
      )}
    </div>
  );
}
