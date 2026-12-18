"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DAILY_GOAL_SECONDS, type FingerPracticeStatus, type PracticePhase } from "@/lib/fingerPracticeConstants";
import { announceChange } from "@/lib/liveEvents";

export type SavePractice = (phase: PracticePhase) => Promise<FingerPracticeStatus & { justCompleted: boolean }>;

export function usePracticeTimer(initial: FingerPracticeStatus, save: SavePractice) {
  const [status, setStatus] = useState(initial);
  const [seconds, setSeconds] = useState(initial.todaySeconds);
  const [syncError, setSyncError] = useState(false);
  const [justCompleted, setCompleted] = useState(false);
  const [running, setRunning] = useState(false);
  const active = useRef(false);
  const confirmed = useRef(initial);
  const anchor = useRef(0);
  const pending = useRef(0);

  const sync = useCallback(async (phase: PracticePhase) => {
    if (confirmed.current.completedToday) return;
    const request = ++pending.current;
    const sentAt = performance.now();
    try {
      const next = await save(phase);
      if (next.justCompleted) {
        setCompleted(true);
        announceChange("status", "page");
      }
      if (request !== pending.current && !next.justCompleted) return;
      setSyncError(false);
      confirmed.current = next;
      setStatus(next);
      anchor.current = sentAt;
      setSeconds(next.todaySeconds);
    } catch {
      if (request === pending.current) setSyncError(true);
    }
  }, [save]);

  const start = useCallback(() => {
    if (active.current) return;
    active.current = true;
    anchor.current = performance.now();
    setCompleted(false);
    setRunning(true);
    void sync("start");
  }, [sync]);

  const pause = useCallback(() => {
    if (!active.current) return;
    active.current = false;
    setRunning(false);
    void sync("pause");
  }, [sync]);

  useEffect(() => {
    if (!running || status.completedToday) return;
    const clock = setInterval(() => {
      const elapsed = Math.floor((performance.now() - anchor.current) / 1000);
      // Only the server can confirm the last second of the daily goal.
      setSeconds(Math.min(DAILY_GOAL_SECONDS - 1, confirmed.current.todaySeconds + Math.min(20, elapsed)));
    }, 250);
    const period = Math.min(15, DAILY_GOAL_SECONDS - status.todaySeconds);
    const heartbeat = setInterval(() => void sync("tick"), Math.max(1, period) * 1000);
    return () => {
      clearInterval(heartbeat);
      clearInterval(clock);
    };
  }, [running, status.completedToday, status.todaySeconds, sync]);

  return { running, start, pause, seconds, status, justCompleted, syncError, retry: () => sync(running ? "tick" : "pause") };
}
