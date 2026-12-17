import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Name filter for the artist / organizer directories: an underlined field under the page title.
 * The (debounced) text lives in the URL as `?q=`, so back/forward and shared links keep it.
 * Returns the current query for the page's request.
 */
export function useDirectoryQuery(): [string, (q: string) => void] {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const setQ = (next: string) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next) p.set("q", next);
        else p.delete("q");
        return p;
      },
      { replace: true },
    );
  return [q, setQ];
}

export function DirectorySearch({ value, onChange, placeholder }: { value: string; onChange: (q: string) => void; placeholder: string }) {
  const [text, setText] = useState(value);

  // Keep the field in step when the URL changes from outside (back/forward).
  useEffect(() => setText(value), [value]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (text.trim() !== value) onChange(text.trim());
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <label className="group relative mt-6 block">
      <span className="sr-only">{placeholder}</span>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden className="pointer-events-none absolute left-1 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-500 group-focus-within:text-brand-600">
        <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
        <path d="m20 20-3-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full border-0 border-b-2 border-ink-900/15 bg-transparent py-3 pl-10 pr-2 text-base text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none focus:ring-0"
      />
    </label>
  );
}
