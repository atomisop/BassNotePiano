"use client";

import { PlanFixPanel } from "@/components/admin/PlanFixPanel";
import type { PlanFix } from "@/lib/planFixes";
import { NotifyNote, useNotifyStudent } from "@/components/admin/NotifyToggle";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "@/components/ui/appIcons";
import { Dialog } from "@/components/ui/Dialog";
import { buttonVariants } from "@/components/ui/button";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { toast } from "@/components/ui/Toaster";
import { pausePlanAdminAction, resumePlanAdminAction } from "@/app/(dashboard)/admin/payment-plans/actions";
import { StatusDot } from "@/components/ui/StatusDot";

export interface PlanPauseState {
  /** The pause is running now. */
  paused: boolean;
  /** ISO end date of a pause that has one; null for an indefinite pause. */
  until: string | null;
}

/** "YYYY-MM-DD" `days` from today on the studio's Eastern calendar. */
const etDateIn = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const tomorrow = () => etDateIn(1);
/** A pause opens on one week, the shortest a family takes away; a 1-day pause was the old default and never what was meant (T16). */
const inOneWeek = () => etDateIn(7);

/**
 * Next to a plan's Active badge. Running plan: Pause opens a small box that asks until when, with the date and the Pause button, and
 * beside them Indefinitely. Paused plan: the badge says until when (or indefinitely) and Resume ends it now.
 */
export function AdminPausePlanButton({ planId, state, compact = false }: { planId: string; state: PlanPauseState; compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(inOneWeek());
  const [busy, setBusy] = useState<"date" | "indefinite" | "resume" | null>(null);
  // The same "Notify" choice as the student page and the Plans list this button sits on.
  const [notify] = useNotifyStudent("student-changes");
  const [refusal, setRefusal] = useState<{ error: string; fix: PlanFix } | null>(null);

  async function run(kind: "date" | "indefinite" | "resume") {
    setBusy(kind);
    const hold = await toast.held(
      kind === "resume" ? "Resuming the plan" : "Pausing the plan",
      () =>
        (kind === "resume" ? resumePlanAdminAction(planId, notify) : pausePlanAdminAction(planId, kind === "date" ? { kind: "until", date } : { kind: "indefinite" }, notify)).catch(() => ({
          ok: false,
          error: "That didn't go through. Try again in a moment.",
        })),
      { mail: notify },
    );
    if (hold.undone) {
      setBusy(null);
      return;
    }
    const result = hold.value;
    setBusy(null);
    if (!result.ok) {
      // A payment waiting for review is settled right here, then the pause is tried again.
      const fix = (result as { fix?: PlanFix | null }).fix;
      if (fix) {
        setRefusal({ error: result.error ?? "Could not do that.", fix });
        setOpen(true);
        return;
      }
      toast.warning(result.error ?? "Could not do that.");
      return;
    }
    setRefusal(null);
    toast.success(kind === "resume" ? "Plan resumed" : "Plan paused");
    setOpen(false);
    router.refresh();
  }

  // Lives in the Plan menu, so it is drawn like the menu's other items (quiet), not as a raised button.
  const button = buttonVariants({ variant: "ghost", size: "sm", className: compact ? "h-8 px-2.5" : "" });

  if (state.paused) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <StatusDot tone="warning">
          {state.until ? `Paused until ${new Date(state.until).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}` : "Paused indefinitely"}
        </StatusDot>
        <button type="button" onClick={() => void run("resume")} aria-busy={busy === "resume"} className={button}>
          {busy === "resume" ? <MorphingSquare size={12} className="mr-1.5 shrink-0" /> : <Play aria-hidden className="mr-1.5 h-3.5 w-3.5" />}
          Resume
        </button>
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setDate(inOneWeek());
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className={button}
      >
        <Pause aria-hidden className="mr-1.5 h-3.5 w-3.5" />
        Pause
      </button>
      <Dialog open={open} onOpenChange={(next) => busy === null && setOpen(next)} title="Pause until when?">
        <NotifyNote on={notify} className="mb-3" />
        {refusal && (
          <div className="mb-3 space-y-2">
            <p className="text-small text-slate-200">{refusal.error}</p>
            <PlanFixPanel fix={refusal.fix} notify={notify} onDone={() => setRefusal(null)} />
          </div>
        )}
        {/* What a pause does, before the button that does it (T16). */}
        <p className="mb-3 text-small text-slate-300">
          Their weekly time stays theirs. The next bill and their credits&apos; expiry move out by the length of the pause, and classes
          inside it are canceled with no charge.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            min={tomorrow()}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Pause until"
            className="h-11 min-w-0 flex-1 rounded-control bg-neu-base px-4 text-body text-slate-100 shadow-pressed-low outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <button type="button" disabled={!date || busy !== null} onClick={() => void run("date")} aria-busy={busy === "date"} className={buttonVariants({ variant: "primary" })}>
            {busy === "date" && <MorphingSquare size={14} className="mr-2 shrink-0" />}
            Pause
          </button>
          <button type="button" disabled={busy !== null} onClick={() => void run("indefinite")} aria-busy={busy === "indefinite"} className={buttonVariants({ variant: "secondary" })}>
            {busy === "indefinite" && <MorphingSquare size={14} className="mr-2 shrink-0" />}
            Indefinitely
          </button>
        </div>
      </Dialog>
    </>
  );
}
