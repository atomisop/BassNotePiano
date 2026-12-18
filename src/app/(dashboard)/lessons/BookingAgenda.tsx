"use client";

import { viewerLocale } from "@/lib/viewerClock";
import { useMemo } from "react";
import { Check } from "@/components/ui/appIcons";
import { dayKey } from "./BookingCalendar";
import { formatOccurrenceTime } from "./BookingParts";

export interface AgendaRow {
  key: string;
  occurrenceDateMs: number;
  scheduledAt: string;
  isBooked: boolean;
  reservedForYou?: boolean;
}

export function BookingAgenda({ rows, pickedKeys, onPick }: {
  rows: AgendaRow[];
  pickedKeys: Set<string>;
  onPick: (key: string, day: string, button: HTMLButtonElement) => void;
}) {
  const dates = useMemo(() => {
    const groups = new Map<string, AgendaRow[]>();
    for (const row of rows.filter((item) => !item.isBooked).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))) {
      const day = dayKey(row.occurrenceDateMs);
      const group = groups.get(day);
      if (group) group.push(row);
      else groups.set(day, [row]);
    }
    return Array.from(groups);
  }, [rows]);
  if (!dates.length) return <p className="text-small text-slate-400">No open times.</p>;
  const dateFormat = new Intl.DateTimeFormat(viewerLocale(), { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <section className="lesson-agenda" aria-label="All open times">
      <h3>All open times</h3>
      {dates.map(([day, group]) => (
        <div className="date-row" key={day} role="group" aria-label={dateFormat.format(new Date(day))}>
          <p>{dateFormat.format(new Date(day))}</p>
          <div>
            {group.map((row) => (
              <button key={row.key} type="button" aria-pressed={pickedKeys.has(row.key)} onClick={(event) => onPick(row.key, day, event.currentTarget)}>
                {pickedKeys.has(row.key) && <Check aria-hidden size={15} />}
                {formatOccurrenceTime(row.scheduledAt)}{row.reservedForYou && " · Reserved for you"}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
