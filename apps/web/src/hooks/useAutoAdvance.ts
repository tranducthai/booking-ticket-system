import { useEffect, useRef, useState } from "react";

/**
 * Calls `advance` every `ms` (a carousel moving on by itself), except while:
 *  - the pointer is over it or focus is inside it (bind the returned handlers on the carousel's root),
 *  - the tab is in the background,
 *  - the visitor asked for reduced motion (then it never starts, and stops if the setting comes on),
 *  - `enabled` is false (e.g. only one item).
 * The timer restarts after every pause and whenever `resetKey` changes (a manual move), so a slide never
 * jumps right after someone moved it.
 */
export function useAutoAdvance(advance: () => void, { ms = 5000, enabled = true, resetKey }: { ms?: number; enabled?: boolean; resetKey?: unknown } = {}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const latest = useRef(advance);
  latest.current = advance;

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const onMotion = () => setReduced(!!media?.matches);
    media?.addEventListener?.("change", onMotion);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      media?.removeEventListener?.("change", onMotion);
    };
  }, []);

  const running = enabled && !hovered && !focused && !hidden && !reduced;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => latest.current(), ms);
    return () => window.clearInterval(id);
  }, [running, ms, resetKey]);

  return {
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
    onFocus: () => setFocused(true),
    onBlur: (e: React.FocusEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
    },
  };
}
