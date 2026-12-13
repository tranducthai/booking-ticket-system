import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { waitingRoomApi } from "../api/events";
import { useAuth } from "../auth/AuthContext";

/**
 * The event's waiting room, for the signed-in account (docs/spec/12-resilience-and-failure-design.md §2.10).
 *
 * Polling status is also the heartbeat that keeps a queued user's place — it keeps running in a background tab,
 * and stops when the page is left, which is what makes "leaving loses your place" work.
 */
export function useWaitingRoom(eventId: string) {
  const qc = useQueryClient();
  const { isAuthenticated } = useAuth();
  const queryKey = ["waiting-room", eventId, isAuthenticated];

  const { data: status } = useQuery({
    queryKey,
    queryFn: () => waitingRoomApi.status(eventId),
    enabled: !!eventId,
    refetchInterval: (q) => {
      const s = q.state.data;
      if (!s?.gated) return false;
      if (s.state === "WAITING") return (s.position ?? 0) > s.maxActive ? 10_000 : 3_000;
      if (s.state === "ADMITTED") return 15_000;
      return false;
    },
    refetchIntervalInBackground: true,
  });

  const join = useMutation({
    mutationFn: () => waitingRoomApi.join(eventId),
    onSuccess: (s) => qc.setQueryData(queryKey, s),
  });
  const leave = useMutation({
    mutationFn: () => waitingRoomApi.leave(eventId),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  });

  // When the turn runs out, ask the server right away instead of waiting for the next poll.
  const turnEndsAt = status?.turnEndsAt;
  useEffect(() => {
    if (!turnEndsAt) return;
    const timer = setTimeout(() => qc.invalidateQueries({ queryKey: ["waiting-room", eventId] }), Math.max(0, new Date(turnEndsAt).getTime() - Date.now()) + 500);
    return () => clearTimeout(timer);
  }, [turnEndsAt, eventId, qc]);

  // The first position seen in this stay in line — the start of the progress bar.
  const [startPosition, setStartPosition] = useState<number | null>(null);
  const waitingPosition = status?.state === "WAITING" ? (status.position ?? null) : null;
  useEffect(() => {
    setStartPosition((prev) => (waitingPosition === null ? null : (prev ?? waitingPosition)));
  }, [waitingPosition]);

  return { status, join, leave, startPosition };
}

/** Current time, re-rendered every second while `ticking` — for countdowns. */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  return now;
}
