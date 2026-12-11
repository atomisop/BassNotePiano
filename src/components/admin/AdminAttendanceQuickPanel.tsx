"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ATTENDANCE_READY_COUNT, OPEN_ATTENDANCE, announce, listen } from "@/lib/topBarEvents";
import { ClipboardCheck } from "@/components/ui/appIcons";

/**
 * The top bar's attendance button, owner only: a shortcut into Today, where classes are marked (G19). It used to be a third full marking
 * screen beside Today and Attendance, with its own words and its own count of every active booking. Its badge is now Needs you's
 * "classes to mark" (T4): the server's count when the page is drawn, then whatever the alerts list last read (SidebarSpotlight
 * announces it), so the badge, the alerts and the Overview say the same number. It polls nothing of its own.
 */
export function AdminAttendanceQuickPanel({ initialToMark = 0 }: { initialToMark?: number }) {
  const [toMark, setToMark] = useState(initialToMark);
  const router = useRouter();

  useEffect(() => setToMark(initialToMark), [initialToMark]);
  useEffect(() => listen(ATTENDANCE_READY_COUNT, (n) => setToMark(typeof n === "number" ? n : 0)), []);
  // The profile menu (the way in on phones) shows the same count, and its row opens Today through this event.
  useEffect(() => listen(OPEN_ATTENDANCE, () => router.push("/admin/today")), [router]);
  useEffect(() => announce(ATTENDANCE_READY_COUNT, toMark), [toMark]);

  const label = toMark > 0 ? `Today's classes, ${toMark} ${toMark === 1 ? "class" : "classes"} to mark` : "Today's classes";
  return (
    <Link
      href="/admin/today"
      prefetch={false}
      aria-label={label}
      title="Today's classes"
      className="tap press relative flex h-9 w-9 items-center justify-center rounded-full bg-neu-base text-slate-400 shadow-raised-low hover:text-slate-200 hover:shadow-raised-mid active:shadow-pressed-low"
    >
      <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden />
      {toMark > 0 && (
        <span aria-hidden className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-50 px-1 text-caption font-bold leading-none text-slate-950">
          {toMark > 9 ? "9+" : toMark}
        </span>
      )}
    </Link>
  );
}
