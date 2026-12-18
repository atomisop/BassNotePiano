"use client";

import { useEffect, useMemo, useState } from "react";
import { etTodayKey } from "@/lib/adminBookingRules";
import { viewerLocale } from "@/lib/viewerClock";
import { ChevronLeft, ChevronRight, ChevronDown } from "@/components/ui/appIcons";
import "./booking.css";

interface OccurrenceLike {
  occurrenceDateMs: number;
  isBooked: boolean;
}

// Slot keys represent the Eastern calendar date stored at UTC midnight.
// Use UTC only for its calendar arithmetic, never to determine "today".
export function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function BookingCalendar({
  occurrences,
  selectedDateKey,
  onSelectDate,
  allowPast = false,
  showList = false,
}: {
  occurrences: OccurrenceLike[];
  selectedDateKey: string | null;
  onSelectDate: (key: string | null) => void;
  allowPast?: boolean;
  showList?: boolean;
}) {
  const today = etTodayKey();
  const dayInfo = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of occurrences) {
      const key = dayKey(o.occurrenceDateMs);
      if (!allowPast && key < today) continue;
      map.set(key, (map.get(key) ?? 0) + (o.isBooked ? 0 : 1));
    }
    return map;
  }, [occurrences, allowPast, today]);
  const months = useMemo(() => {
    const monthKeys = new Set(Array.from(dayInfo.keys(), (key) => key.slice(0, 7)));
    if (!monthKeys.size || allowPast) monthKeys.add(today.slice(0, 7));
    return Array.from(monthKeys).sort();
  }, [dayInfo, today, allowPast]);
  const [month, setMonth] = useState(selectedDateKey?.slice(0, 7) ?? (allowPast ? today.slice(0, 7) : months[0]));
  const current = months.includes(month) ? month : months[0];
  const index = months.indexOf(current);
  const first = new Date(current + "-01T00:00:00Z");
  const year = first.getUTCFullYear();
  const monthIndex = first.getUTCMonth();
  const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const locale = viewerLocale();
  const longDate = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });
  const monthTitle = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  useEffect(() => {
    if (selectedDateKey) setMonth(selectedDateKey.slice(0, 7));
  }, [selectedDateKey]);

  function moveTo(next: string) {
    if (!next) return;
    setMonth(next);
    // Leave weekly-time and admin confirmations to their own buttons.
    if (!showList || !selectedDateKey) return;
    const day = Array.from(dayInfo).filter(([date, count]) => date.startsWith(next) && count > 0).map(([date]) => date).sort()[0];
    onSelectDate(day ?? null);
  }

  return (
    <div className="date-picker" role="group" aria-label="Choose a class date">
      <div className="date-nav">
        <button type="button" onClick={() => moveTo(months[index - 1])} disabled={index === 0} aria-label="Previous month">
          <ChevronLeft aria-hidden size={18} />
        </button>
        <div>
          <span aria-live="polite">{monthTitle.format(first)}</span>
          {months.length > 1 && <>
            <ChevronDown aria-hidden size={14} />
            <select aria-label="Month" value={current} onChange={(event) => moveTo(event.target.value)}>
              {months.map((key) => <option key={key} value={key}>{monthTitle.format(new Date(key + "-01T00:00:00Z"))}</option>)}
            </select>
          </>}
        </div>
        <button type="button" onClick={() => moveTo(months[index + 1])} disabled={index === months.length - 1} aria-label="Next month">
          <ChevronRight aria-hidden size={18} />
        </button>
      </div>
      <div className="date-grid no-wave">
        {Array.from({ length: 7 }, (_, i) => (
          <span aria-hidden key={i}>{weekday.format(new Date(Date.UTC(2026, 0, 4 + i)))}</span>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = Date.UTC(year, monthIndex, i + 1);
          const key = dayKey(date);
          const open = dayInfo.get(key);
          const status = open === undefined ? "Unavailable" : open === 0 ? "Full" : open === 1 ? "1 open time" : `${open} open times`;
          return (
            <button
              type="button"
              key={key}
              style={i === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined}
              disabled={!open}
              data-day={key}
              aria-current={today === key ? "date" : undefined}
              aria-pressed={selectedDateKey === key}
              aria-label={`${longDate.format(date)}, ${status}`}
              onClick={() => onSelectDate(key)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      {showList && (
        <div className="date-info">
          <span>Open dates</span>
          <button type="button" aria-pressed={!selectedDateKey}
            onClick={() => {
              const firstOpen = Array.from(dayInfo).filter(([key, count]) => key.startsWith(current) && count > 0).map(([key]) => key).sort()[0];
              onSelectDate(selectedDateKey ? null : firstOpen ?? null);
            }}>
            {selectedDateKey ? "List all times" : "Choose a date"}
          </button>
        </div>
      )}
    </div>
  );
}
