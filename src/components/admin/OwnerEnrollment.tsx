"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { enrollmentContextAction, enrollmentSlotAction, enrollStudentAction } from "@/app/(dashboard)/admin/payment-plans/enrollment-actions";
import { useNotifyStudent } from "@/components/admin/NotifyToggle";
import { ANOTHER_TIME, AnotherTimeFields, ClashMover, TimeFacts, fieldClass } from "@/components/admin/WeeklyTimeParts";
import { CalendarCheck } from "@/components/ui/appIcons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/Toaster";
import { addBillingCycles } from "@/lib/billingCycle";
import { etWallTimeToUtc } from "@/lib/classScheduleLabels";
import { newIdempotencyKey } from "@/lib/idempotencyClient";
import type { EnrollmentContext, EnrollmentInput, EnrollmentResult } from "@/lib/ownerEnrollment";
import { usd } from "@/lib/paymentReceiptRules";
import type { PlanSetupSlot } from "@/lib/planSetup";
import { cleanPersonName, hasFirstAndLastName, MAX_PERSON_NAME_LENGTH } from "@/lib/studentName";
import { clashSummary, DAY_NAMES, firstClearDate, weekdayDay, type TypedWeeklyTime } from "@/lib/weeklyTimeRules";

const panel = "grid min-w-0 gap-5 rounded-2xl bg-neu-base p-4 shadow-raised-low sm:p-5";
const label = "mb-1.5 block text-small font-medium text-slate-200";
const optionClass = (active: boolean) => `flex min-h-11 cursor-pointer items-center gap-2 rounded-xl p-3 ${active ? "bg-slate-50/10 ring-1 ring-inset ring-slate-50/60" : "bg-slate-50/5"}`;
const clearStart = (slot: PlanSetupSlot) => firstClearDate(slot.dates, slot.clashes.map((c) => c.date));
const calendarDate = (ymd: string) => {
  const [year, month, day] = ymd.split("-").map(Number);
  return etWallTimeToUtc(year, month, day, 0, 0);
};
const dateLabel = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

export function OwnerEnrollment({ initialEmail = "", initialName = "" }: { initialEmail?: string; initialName?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [context, setContext] = useState<EnrollmentContext | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState("");
  const emailField = useRef<HTMLInputElement>(null);
  const checkedInitial = useRef(false);

  async function checkEmail(address: string) {
    setError("");
    setLooking(true);
    try {
      const response = await enrollmentContextAction(address.trim());
      if (response.ok) setContext(response.context);
      else setError(response.error);
    } catch {
      setError("Couldn’t check that email. Try again.");
    } finally {
      setLooking(false);
    }
  }

  useEffect(() => {
    if (initialEmail && !checkedInitial.current) {
      checkedInitial.current = true;
      void checkEmail(initialEmail);
    }
  }, [initialEmail]);

  function reset(another: boolean) {
    setContext(null);
    if (another) setEmail("");
    requestAnimationFrame(() => emailField.current?.select());
  }

  // Changing students unmounts all the previous account's choices, including the first payment.
  if (context) {
    const contactName = context.email === initialEmail.trim().toLowerCase() ? initialName : "";
    return <EnrollmentFields context={context} contactName={contactName} reset={reset} />;
  }
  return (
    <form className={panel} onSubmit={(event) => {
      event.preventDefault();
      if (!looking) void checkEmail(email);
    }}>
      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="min-w-0">
          <span className={label}>Student email</span>
          <input ref={emailField} className={fieldClass} required type="email" maxLength={254} autoComplete="off" placeholder="name@example.com"
            disabled={looking} value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} />
        </label>
        <Button type="submit" className="min-h-11" loading={looking} disabled={!email.trim()}>Check email</Button>
      </div>
      {error && <p role="alert" className="text-small text-red-400">{error}</p>}
    </form>
  );
}

function EnrollmentFields({ context, contactName, reset }: { context: EnrollmentContext; contactName: string; reset: (another: boolean) => void }) {
  const router = useRouter();
  const { account, email, terms, waitingPlanId } = context;
  const preferred = context.slots.find((s) => s.key === context.preferredSlotKey);
  const [name, setName] = useState(account ? account.name ?? "" : contactName);
  const [plan, setPlan] = useState(terms[0]);
  const [slots, setSlots] = useState(context.slots);
  const [slotKey, setSlotKey] = useState(preferred?.key ?? (slots.length ? "" : ANOTHER_TIME));
  const [first, setFirst] = useState(() => {
    if (!preferred) return "";
    return context.firstClassDate && preferred.dates.includes(context.firstClassDate) ? context.firstClassDate : clearStart(preferred) ?? "";
  });
  const [takeHeld, setTakeHeld] = useState(false);
  const [bill, setBill] = useState<EnrollmentInput["firstBill"] | null>(null);
  const [paymentMethod, setPaymentMethod] = useState(context.paymentMethod);
  const [notify, setNotify] = useNotifyStudent("owner-enrollment", true);
  const [busy, setBusy] = useState<"checking" | "saving" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<EnrollmentResult | null>(null);
  const [key] = useState(newIdempotencyKey);
  const [openedAt] = useState(() => new Date());

  const slot = slots.find((s) => s.key === slotKey);
  const held = slot?.holds.some((h) => !h.mine);
  const clear = slot && clearStart(slot);
  const conflicts = !clear || first < clear;
  const firstBill = plan.priceCents === 0 ? "scholarship" : bill;
  // The first cycle starts at Eastern midnight, or at activation for a same-day start.
  const startsAt = first && plan.cycles > 1 ? calendarDate(first) : null;
  const nextDate = startsAt ? addBillingCycles(startsAt > openedAt ? startsAt : openedAt, 1) : null;
  const validName = !!account || (name.length <= MAX_PERSON_NAME_LENGTH && hasFirstAndLastName(cleanPersonName(name)));
  const ready = !busy && validName && !!slot && !conflicts && (!held || takeHeld) && !!firstBill;

  function selectTime(value: string, choice = slots.find((s) => s.key === value)) {
    setSlotKey(value);
    setFirst(choice ? clearStart(choice) ?? "" : "");
    setTakeHeld(false);
    setError("");
  }

  async function checkTime(time: TypedWeeklyTime) {
    setBusy("checking");
    setError("");
    try {
      const result = await enrollmentSlotAction(email, time);
      if (!result.ok) return setError(result.error);
      const checked = result.slot;
      setSlots((current) => [...current.filter((s) => s.key !== checked.key), checked]);
      selectTime(checked.key, checked);
    } catch {
      setError("Couldn’t check this time. Try again.");
    } finally {
      setBusy(null);
    }
  }

  // A clash was moved: read the times again so the one picked shows as free, keeping the choice.
  async function afterClassMoved() {
    const picked = slots.find((x) => x.key === slotKey);
    try {
      if (picked?.newTime) return void (await checkTime(picked.newTime));
      const response = await enrollmentContextAction(email);
      if (!response.ok) return;
      setSlots(response.context.slots);
      const again = response.context.slots.find((x) => x.key === slotKey);
      if (again) selectTime(again.key, again);
    } catch {}
  }

  async function activate() {
    if (!ready || !slot || !firstBill) return;
    setBusy("saving");
    setError("");
    try {
      const response = await enrollStudentAction({
        email, name: cleanPersonName(name), accountId: account?.id ?? null, waitingPlanId,
        term: plan.term, expectedPriceCents: plan.priceCents, firstBill, paymentMethod,
        scheduleId: slot.scheduleId, chunkIndex: slot.chunkIndex, newTime: slot.newTime, firstClassDate: first,
      }, key, notify);
      if (!response.ok) return setError(response.error);
      setDone(response.result);
      router.refresh();
    } catch {
      setError("Couldn’t confirm activation. Check the student’s plan before trying again.");
    } finally {
      setBusy(null);
    }
  }

  if (done) return <EnrollmentSuccess result={done} email={email} name={cleanPersonName(name)} needsSetup={!account?.verified}
    priceCents={plan.priceCents} another={() => reset(true)} />;

  return (
    <fieldset disabled={!!busy} className={panel}>
      <legend className="sr-only">Enrollment details</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 [overflow-wrap:anywhere]" role="status">
          <p className="font-semibold text-slate-50">{account ? account.name || "Existing student" : "New student"}</p>
          <p className="text-small text-slate-400">{email}</p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => reset(false)}>Change email</Button>
      </div>
      {!account && (
        <label className="min-w-0">
          <span className={label}>First and last name</span>
          <input type="text" autoComplete="off" required maxLength={MAX_PERSON_NAME_LENGTH} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
          <span className="mt-1 block text-small text-slate-400">Activating this plan creates their account. They can verify their email later to sign in.</span>
        </label>
      )}

      <fieldset className="min-w-0">
        <legend className={label}>{waitingPlanId ? "Plan awaiting its first payment" : "Plan length"}</legend>
        <div className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr">
          {terms.map((t) => (
            <label key={t.term} className={terms.length > 1 ? optionClass(t.term === plan.term) : "block"}>
              {terms.length > 1 && <input type="radio" name="term" checked={plan.term === t.term} className="h-4 w-4 shrink-0 accent-signal"
                onChange={() => { setPlan(t); setBill(null); setError(""); }} />}
              <span className="grid gap-0.5 text-small">
                <span className="font-semibold text-slate-100">{t.label}</span>
                <span className="tabular-nums text-slate-300">
                  {t.listAmountCents !== null && t.listAmountCents > t.priceCents && <s className="mr-1 text-slate-400">{usd(t.listAmountCents)}</s>}
                  {usd(t.priceCents)}{t.cycles > 1 ? " every 28 days" : " for 28 days"}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="min-w-0">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <label className="min-w-0">
            <span className={label}>Weekly time (ET)</span>
            <select className={fieldClass} value={slotKey} onChange={(e) => selectTime(e.target.value)}>
              <option value="">Pick a time</option>
              {DAY_NAMES.map((day, i) => {
                const group = slots.filter((s) => s.dayOfWeek === i);
                return group.length > 0 && (
                  <optgroup key={day} label={day}>
                    {group.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}{s.holds.length ? " (held)" : ""}{s.clashes.length ? " (partly booked)" : ""}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
              <option value={ANOTHER_TIME}>Another time</option>
            </select>
          </label>
          <label className="min-w-0">
            <span className={label}>First class</span>
            <select className={fieldClass} value={first} disabled={!slot || !clear} onChange={(e) => { setFirst(e.target.value); setError(""); }}>
              {!first && <option value="">{slot ? "No dates available" : "Pick a time first"}</option>}
              {slot?.dates.map((d) => (
                <option key={d} value={d} disabled={!clear || d < clear}>{weekdayDay(d)}{!clear || d < clear ? " (unavailable)" : ""}</option>
              ))}
            </select>
          </label>
        </div>
        {slotKey === ANOTHER_TIME && <AnotherTimeFields onUse={checkTime} busy={busy === "checking"} hint="Enter the start time in Eastern time. Each class lasts 45 minutes." />}
        {slot && <TimeFacts holds={slot.holds} waiting={slot.waiting} isNew={!!slot.newTime} />}
        {slot && slot.clashes.length > 0 && (
          <p className={`mt-2 text-small ${conflicts ? "text-yellow-300" : "text-slate-400"}`}>
            {clashSummary(slot.clashes)}. {clear ? `This time is free from ${weekdayDay(clear)}.` : "Choose another time."}
          </p>
        )}
        {/* The class in the way is moved right here, the way Set up plan does it, and the time then reads as free. */}
        {slot && conflicts && slot.clashes.length > 0 && (
          <ul className="mt-2 grid gap-2">
            {slot.clashes.map((c) => (
              <ClashMover key={c.bookingId} clash={c} notify={notify} onMoved={() => void afterClassMoved()} />
            ))}
          </ul>
        )}
        {held && (
          <label className="mt-2 flex min-h-11 items-center gap-2 text-small text-slate-200">
            <input type="checkbox" checked={takeHeld} onChange={(e) => setTakeHeld(e.target.checked)} className="h-4 w-4 accent-signal" />
            Use this time anyway and keep the other hold on Contacts
          </label>
        )}
      </div>

      {plan.priceCents > 0 && (
        <fieldset className="min-w-0">
          <legend className={label}>First bill</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["received", "waived"] as const).map((choice) => (
              <label key={choice} className={optionClass(bill === choice)}>
                <input type="radio" name="firstBill" checked={bill === choice} className="h-4 w-4 shrink-0 accent-signal" onChange={() => { setBill(choice); setError(""); }} />
                <span className="grid gap-0.5 text-small">
                  <span className="font-semibold text-slate-100">{choice === "received" ? "Payment received" : "Cover first 28 days"}</span>
                  <span className="text-slate-300">{choice === "received" ? `Record ${usd(plan.priceCents)} already paid.` : `The studio waives ${usd(plan.priceCents)}.`}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {firstBill === "received" && (
        <label className="min-w-0">
          <span className={label}>Payment method on receipt</span>
          <select className={fieldClass} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value === "VENMO" ? "VENMO" : "ZELLE")}>
            <option value="ZELLE">Zelle</option>
            <option value="VENMO">Venmo</option>
          </select>
        </label>
      )}
      <div className="grid gap-1 border-t border-slate-50/10 pt-4 text-small tabular-nums text-slate-300" aria-live="polite">
        {firstBill ? (
          <>
            <p className="font-semibold text-slate-50">
              {usd(plan.priceCents * (plan.cycles - (firstBill === "waived" ? 1 : 0)))} total for the student
            </p>
            <p>{firstBill === "scholarship" ? "Their scholarship covers the plan." : plan.cycles === 1 ? "No further bills." :
              `${plan.cycles - 1} remaining bills of ${usd(plan.priceCents)} every 28 days.${nextDate ? ` Next bill on ${dateLabel(nextDate)}.` : ""}`}</p>
          </>
        ) : <p>Choose how to settle the first bill.</p>}
        <p>Activation closes any open individual plan links for this email. The student won&apos;t be charged automatically.</p>
        {firstBill && !ready && !busy && (
          <p className="text-yellow-300">
            {!validName ? "Enter the student’s first and last name." : !slot ? "Pick a weekly time." : conflicts ? "Pick an available first class." : "Confirm the hold before activating."}
          </p>
        )}
      </div>
      {error && <p role="alert" className="text-small text-red-400">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small text-slate-200">
          <Switch checked={notify} onCheckedChange={setNotify} />
          Notify student
        </label>
        <Button type="button" className="min-h-11 w-full sm:w-auto" loading={busy === "saving"} disabled={!ready} onClick={activate}>Activate plan</Button>
      </div>
    </fieldset>
  );
}

function EnrollmentSuccess({ result, email, name, needsSetup, priceCents, another }: {
  result: EnrollmentResult; email: string; name: string; needsSetup: boolean; priceCents: number; another: () => void;
}) {
  const [link, setLink] = useState("");
  async function copy() {
    const url = `${window.location.origin}/verify-email?email=${encodeURIComponent(email)}&setup=1`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Sign-in link copied");
    } catch {
      setLink(url);
    }
  }

  return (
    <div className={panel}>
      <div role="status" className="grid gap-1 text-small text-slate-300 [overflow-wrap:anywhere]">
        <h2 className="flex items-center gap-2 text-title font-semibold text-slate-50"><CalendarCheck aria-hidden className="h-5 w-5 shrink-0" />Plan activated</h2>
        <p>Four weekly classes booked for {name || email}, starting {result.firstClass}.</p>
        <p>{!priceCents ? "Their scholarship covers the plan." : result.nextBill ? `Next bill${result.warning ? "" : ` of ${usd(priceCents)}`} on ${dateLabel(calendarDate(result.nextBill))}.` : "No further bills. The plan appears under Completed while lesson access stays active."}</p>
        {result.warning && <p className="text-yellow-300">{result.warning}</p>}
      </div>
      {needsSetup && (
        <div className="grid min-w-0 gap-2">
          <p className="text-small text-slate-400 [overflow-wrap:anywhere]">They can verify {email} to access their classes online.</p>
          <Button className="justify-self-start" type="button" variant="secondary" onClick={copy}>Copy sign-in link</Button>
          {link && <label className="min-w-0"><span className={label}>Copy this sign-in link</span><input className={fieldClass} value={link} readOnly onFocus={(e) => e.currentTarget.select()} /></label>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/admin/users/${result.userId}`} className={buttonVariants()}>View student</Link>
        <Button type="button" variant="secondary" onClick={another}>Enroll another</Button>
      </div>
    </div>
  );
}
