"use client";

import { useEffect, useState } from "react";
import { PersonLink } from "@/components/admin/PersonSheet";

/**
 * The students opened most recently on this device, as chips above the People list (2026-12-30): the ones a teacher goes back to are
 * one tap away, with no typing. Kept in this browser only (name and id of the last six), never sent anywhere.
 */
const KEY = "bnp-recent-people";
const MAX = 6;
type Entry = { id: string; name: string };

function read(): Entry[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((e): e is Entry => typeof e?.id === "string" && typeof e?.name === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Dropped on a person's page: remembers them as the latest one opened. Draws nothing. */
export function RememberPerson({ id, name }: Entry) {
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify([{ id, name }, ...read().filter((e) => e.id !== id)].slice(0, MAX)));
    } catch {}
  }, [id, name]);
  return null;
}

export function RecentPeople() {
  const [list, setList] = useState<Entry[]>([]);
  useEffect(() => setList(read()), []);
  if (list.length === 0) return null;
  return (
    <nav aria-label="Recently opened" className="mb-3 flex items-center gap-2 overflow-x-auto pb-1">
      <span className="shrink-0 text-small text-slate-500">Recent</span>
      {list.map((e) => (
        <PersonLink key={e.id} id={e.id} className="tap inline-flex shrink-0 items-center rounded-full bg-neu-base px-3 py-1.5 text-small font-medium text-slate-100 hover:bg-slate-50/8">
          {e.name}
        </PersonLink>
      ))}
    </nav>
  );
}
