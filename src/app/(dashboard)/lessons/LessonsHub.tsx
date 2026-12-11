"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs } from "@/components/ui/Tabs";

type HubTab = "weekly" | "extra";

/** The tab an address asks for, or null when it names none. A `move=` link is always about the booking calendar. */
function tabFromParams(params: URLSearchParams | null): HubTab | null {
  if (!params) return null;
  if (params.get("move")) return "extra";
  const tab = params.get("tab");
  if (tab === "extra" || tab === "weekly") return tab;
  if (params.has("changeTime")) return "weekly";
  return null;
}

/**
 * What a student on a payment plan sees at /lessons: their locked-in weekly
 * class on one tab, and extra sessions (booked with credits bought at $40 each)
 * on the other. Same sliding tabs as the rest of the app. A group plan member
 * with no weekly time of their own books every class themselves, so for them
 * the tabs read "My classes" and "Book a class".
 *
 * The tab follows the address on every change, not only the first load (U1, U2): a "Book a class" or "Move this week" link
 * pointing at this same page used to change the address and leave the tab where it was. A tap on a tab writes it back to the
 * address, so the next such link is a real change again.
 */
export function LessonsHub({
  weekly,
  extras,
  initialTab = "weekly",
  weeklyLabel = "My weekly class",
  extraLabel = "Extra sessions",
}: {
  weekly: ReactNode;
  extras: ReactNode;
  initialTab?: HubTab;
  weeklyLabel?: string;
  extraLabel?: string;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<HubTab>(initialTab);
  const tabsRef = useRef<HTMLDivElement>(null);
  const firstRun = useRef(true);
  // The address this component wrote itself on a tab tap: following it back would only scroll the page for nothing.
  const wroteAddress = useRef<string | null>(null);

  const asked = tabFromParams(params);
  const addressKey = params?.toString() ?? "";
  useEffect(() => {
    // The first paint already used initialTab, which the server worked out from the same address.
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (wroteAddress.current === addressKey) return;
    // Nothing to show when the address asks for the tab already open (it also changes when a move link is spent).
    if (!asked || asked === tab) return;
    setTab(asked);
    // A move link scrolls to the calendar itself (ClassBookingClient), and a time change to its picker (ScheduleClient).
    if (params?.get("move") || params?.has("changeTime")) return;
    // Bring the tabs into view and hand them focus, so the change is seen and a keyboard user lands on it.
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tabsRef.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    tabsRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    // The address is what changed; `asked` is read from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressKey]);

  function choose(next: HubTab) {
    setTab(next);
    const query = new URLSearchParams(params?.toString() ?? "");
    query.set("tab", next);
    // A move or a time change was a one-time request: leaving it in the address would start it again.
    query.delete("move");
    query.delete("changeTime");
    wroteAddress.current = query.toString();
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }

  return (
    <div>
      <div ref={tabsRef} className="mx-auto mb-6 w-full max-w-wide scroll-mt-24">
        <Tabs<HubTab>
          label="Your classes"
          value={tab}
          onChange={choose}
          items={[
            { id: "weekly", label: weeklyLabel },
            { id: "extra", label: extraLabel },
          ]}
        />
      </div>
      {/* Both stay mounted so a half-picked day or typed email survives a tab switch. */}
      <div hidden={tab !== "weekly"} className="tab-in">{weekly}</div>
      <div hidden={tab !== "extra"} className="tab-in">{extras}</div>
    </div>
  );
}
