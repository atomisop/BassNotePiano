import { cn } from "@/lib/utils";

/**
 * The one look for tab-like controls, an iOS segmented control: a quiet grey track with the chosen item on a lighter capsule in the
 * text colour (never red; see "Clean" in DESIGN.md).
 * `Tabs` (buttons) and every row of links that works like tabs (admin filters, admin sections) share it.
 */
export const TAB_TRACK =
  "seg-track inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

export function tabItem(active: boolean, opts?: { thumb?: boolean }): string {
  return cn(
    "tap press relative inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-small font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4",
    active ? cn("text-slate-50", !opts?.thumb && "seg-on") : "text-slate-400 hover:text-slate-100",
  );
}
