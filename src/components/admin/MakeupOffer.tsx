"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { toast } from "@/components/ui/Toaster";
import { adminBookAtSlotAction, getOpenSlotsAction } from "@/app/(dashboard)/admin/schedule/actions";
import { newIdempotencyKey } from "@/lib/idempotencyClient";
import { formatEtShort } from "@/lib/classScheduleLabels";

/**
 * Right after a call-out or a cancel: the next three open times for this student, each one tap to book the makeup (2026-12-30).
 * The times are the ones the student would see (a time kept by another plan or held for a contact is left out, since those ask a
 * question first). Their kept makeup credit pays for it; a booking the rules refuse says why in plain words.
 */
export function MakeupOffer({
  studentId,
  first,
  notify,
  onBooked,
  heading,
  what = "makeup",
}: {
  studentId: string;
  first: string;
  notify: boolean;
  /** Called with the booked class's start (ISO). */
  onBooked?: (scheduledAt: string) => void;
  /** The line above the times; a makeup by default. Also used to offer another time for a request that cannot be confirmed. */
  heading?: string;
  /** The word for what is being booked in the messages ("makeup" or "class"). */
  what?: string;
}) {
  const router = useRouter();
  const [slots, setSlots] = useState<{ scheduleId: string; occurrenceDateMs: number; chunkIndex: number; scheduledAt: string }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [booked, setBooked] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getOpenSlotsAction(studentId)
      .then((res) => {
        if (!alive) return;
        const now = Date.now();
        setSlots(res.open.filter((s) => !s.heldFor && new Date(s.scheduledAt).getTime() > now).slice(0, 3));
      })
      .catch(() => alive && setSlots([]));
    return () => {
      alive = false;
    };
  }, [studentId]);

  async function book(slot: NonNullable<typeof slots>[number]) {
    setBusy(slot.scheduledAt);
    const result = await adminBookAtSlotAction(studentId, slot, { key: newIdempotencyKey() }, notify).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment." }));
    setBusy(null);
    if (!result.ok) return void toast.error(result.error);
    setBooked(slot.scheduledAt);
    toast.success(`${first}'s ${what} is booked for ${formatEtShort(slot.scheduledAt)}.`);
    onBooked?.(slot.scheduledAt);
    router.refresh();
  }

  if (booked) return <p className="text-small text-slate-300">Booked for {formatEtShort(booked)}.</p>;
  if (slots === null) return <MorphingSquare size={14} />;
  if (slots.length === 0) return <p className="text-small text-slate-400">{what === "makeup" ? "No open time to offer right now. Their makeup stays on your Follow up list." : "No open time to offer right now."}</p>;
  return (
    <div role="group" aria-label={`Book ${first}'s ${what}`}>
      <p className="mb-1.5 text-small text-slate-400">{heading ?? `Book ${first}'s makeup now:`}</p>
      <div className="flex flex-wrap gap-2">
        {slots.map((s) => (
          <button key={`${s.scheduleId}:${s.occurrenceDateMs}:${s.chunkIndex}`} type="button" disabled={busy !== null} onClick={() => void book(s)} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {busy === s.scheduledAt && <MorphingSquare size={12} className="mr-1.5 shrink-0" />}
            {formatEtShort(s.scheduledAt)}
          </button>
        ))}
      </div>
    </div>
  );
}
