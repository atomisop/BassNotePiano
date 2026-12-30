"use client";

import { useEffect, useState } from "react";
import { PersonLink } from "@/components/admin/PersonSheet";
import { Star } from "@/components/ui/appIcons";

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

const FAV_KEY = "bnp-favorite-people";
const FAV_MAX = 12;
const FAV_EVENT = "bnp-favorites-changed";

function readFavorites(): Entry[] {
  try {
    const list = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((e): e is Entry => typeof e?.id === "string" && typeof e?.name === "string").slice(0, FAV_MAX) : [];
  } catch {
    return [];
  }
}

/**
 * The star beside a student's name: the ones a teacher opens most stay as chips above the People list. Like Recent, kept in this
 * browser only (up to twelve names and ids).
 */
export function FavoriteStar({ id, name, className }: Entry & { className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(readFavorites().some((e) => e.id === id));
    sync();
    window.addEventListener(FAV_EVENT, sync);
    return () => window.removeEventListener(FAV_EVENT, sync);
  }, [id]);
  function toggle() {
    try {
      const rest = readFavorites().filter((e) => e.id !== id);
      localStorage.setItem(FAV_KEY, JSON.stringify(on ? rest : [{ id, name }, ...rest].slice(0, FAV_MAX)));
      window.dispatchEvent(new Event(FAV_EVENT));
    } catch {}
  }
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={`Favorite ${name}`} title={on ? "Remove from favorites" : "Add to favorites"} onClick={toggle} className={`tap hit-slop inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${on ? "text-signal-fg" : "text-slate-500 hover:text-slate-200"} ${className ?? ""}`}>
      <Star aria-hidden className="h-5 w-5" fill={on ? "currentColor" : undefined} />
    </button>
  );
}

const chip = "tap inline-flex shrink-0 items-center rounded-full bg-neu-base px-3 py-1.5 text-small font-medium text-slate-100 hover:bg-slate-50/8";

export function RecentPeople() {
  const [list, setList] = useState<Entry[]>([]);
  const [favorites, setFavorites] = useState<Entry[]>([]);
  useEffect(() => {
    setList(read());
    const sync = () => setFavorites(readFavorites());
    sync();
    window.addEventListener(FAV_EVENT, sync);
    return () => window.removeEventListener(FAV_EVENT, sync);
  }, []);
  // Someone starred is not repeated under Recent.
  const recent = list.filter((e) => !favorites.some((f) => f.id === e.id));
  if (recent.length === 0 && favorites.length === 0) return null;
  return (
    <>
      {favorites.length > 0 && (
        <nav aria-label="Favorites" className="mb-2 flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-small text-slate-500">Favorites</span>
          {favorites.map((e) => (
            <PersonLink key={e.id} id={e.id} className={chip}>
              {e.name}
            </PersonLink>
          ))}
        </nav>
      )}
      {recent.length > 0 && <RecentRow list={recent} />}
    </>
  );
}

function RecentRow({ list }: { list: Entry[] }) {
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
