"use client";

import { useEffect, useState } from "react";

/**
 * Class times are Eastern everywhere (DESIGN.md "Times"). For someone in another time zone (many students live outside the US), this adds
 * one quiet line under a chosen weekly time: what it is on their own clock. It shows nothing for a viewer already on Eastern time.
 */

const ET = "America/New_York";

function etParts(t: number) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: ET, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
}

/** The real instant of an Eastern wall-clock time. */
function etWallToInstant(y: number, m: number, d: number, h: number, min: number): Date {
  const guess = Date.UTC(y, m - 1, d, h, min);
  const first = guess - (etParts(guess) - guess);
  return new Date(first - (etParts(first) - guess));
}

/** The next class of a weekly Eastern time (day 0 = Sunday, "HH:mm"), as a real instant. */
export function nextWeeklyInstant(dayOfWeek: number, startTime: string, now: Date = new Date()): Date {
  const [h, m] = startTime.split(":").map(Number);
  const today = new Date(etParts(now.getTime()));
  for (let i = 0; i < 8; i++) {
    const d = new Date(today.getTime() + i * 86_400_000);
    if (d.getUTCDay() !== dayOfWeek) continue;
    const at = etWallToInstant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), h, m);
    if (at.getTime() > now.getTime()) return at;
  }
  const d = new Date(today.getTime() + 7 * 86_400_000);
  return etWallToInstant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), h, m);
}

export function YourLocalTime({ dayOfWeek, startTime }: { dayOfWeek: number; startTime: string }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || zone === ET) return setText(null);
    const at = nextWeeklyInstant(dayOfWeek, startTime);
    const mine = at.toLocaleString(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" });
    const theirs = at.toLocaleString(undefined, { weekday: "long", hour: "numeric", minute: "2-digit", timeZone: ET });
    setText(mine === theirs ? null : `That is ${mine} your time.`);
  }, [dayOfWeek, startTime]);
  if (!text) return null;
  return <p className="mt-2 px-1 text-small text-slate-400">{text}</p>;
}
