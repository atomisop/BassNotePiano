"use client";

import { TurnstileWidget, type CaptchaState } from "@/components/security/TurnstileWidget";
import { EmailTypoHint } from "@/components/auth/EmailTypoHint";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import type { PrimaryInstrument, SkillLevel } from "@prisma/client";
import { INSTRUMENTS_COMING_SOON } from "@/lib/classRegistrationLabels";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { Check } from "@/components/ui/appIcons";
import { submitClassRegistrationAction } from "./actions";
import { buttonVariants } from "@/components/ui/button";

const INSTRUMENTS: { value: PrimaryInstrument; label: string }[] = [
  { value: "PIANO_KEYBOARD", label: "Piano or keyboard" },
  { value: "BASS", label: "Bass" },
  { value: "GUITAR", label: "Guitar" },
  { value: "DRUMS", label: "Drums" },
  { value: "VOCAL", label: "Vocal" },
  { value: "OTHER", label: "Other" },
];

const SKILL_LEVELS: { value: SkillLevel; label: string }[] = [
  { value: "BEGINNER", label: "Beginner" },
  { value: "INTERMEDIATE", label: "Intermediate" },
  { value: "ADVANCED", label: "Advanced" },
];

export function ClassRegistrationForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [instrument, setInstrument] = useState<PrimaryInstrument | null>(null);
  const [skillLevel, setSkillLevel] = useState<SkillLevel | null>(null);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  // Honeypot, see submitClassRegistrationAction. Real visitors never see or fill it.
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const [captchaState, setCaptchaState] = useState<CaptchaState>("off");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const pending = !ready || submitting || captchaState === "blocked" || captchaState === "loading";
  // The long form shrinks to a short card on success, which can leave it under the top bar: bring it into view.
  const thanksRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (success) {
      thanksRef.current?.focus({ preventScroll: true });
      thanksRef.current?.scrollIntoView({ block: "center" });
    }
  }, [success]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setError(null);

    if (!instrument || !skillLevel) {
      setError("Choose an instrument and skill level.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitClassRegistrationAction({
        fullName, email, phone, instrument, skillLevel, notes, website, turnstileToken,
      });
      if (!result.ok) {
        setCaptchaReset((n) => n + 1);
        setError(result.error);
        return;
      }
      setSuccess(true);
    } catch {
      setCaptchaReset((n) => n + 1);
      setError("We couldn’t confirm your message. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div ref={thanksRef} tabIndex={-1} role="status" className="class-sent">
        <Check size={28} aria-hidden />
        <h2>Thanks, {fullName.trim().split(/\s+/)[0]}.</h2>
        <p>A teacher will contact you by email or phone to discuss your first lesson.</p>
        <Link className="site-link" href="/#try-it">Try the sample lesson</Link>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="relative">
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="cls-hp">Leave this empty</label>
        <input id="cls-hp" name="bn_trap_x7" type="text" tabIndex={-1} autoComplete="off" data-lpignore="true" data-1p-ignore data-form-type="other" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>
      {/* Every label is tied to its field with htmlFor/id.
          These labels used to be plain siblings with no association, which
          looks identical on screen but leaves a screen reader announcing four
          unlabelled fields, the placeholder is not a substitute, since it
          disappears the moment you start typing. It also means tapping the
          label now focuses the field, which is the behaviour people expect on
          a phone where the targets are small. */}
      {/* Two short groups instead of one long form: how to reach you, then what you want to learn. */}
      {/* Each group's legend is the one heading inside it; the field labels under it stay small and muted, and the space
          between the groups is bigger than the space inside one. */}
      <fieldset>
        <legend>How to reach you</legend>
        <div className="class-fields">
          <label className="class-wide" htmlFor="reg-full-name">Full name
            <input data-bare id="reg-full-name" name="fullName" type="text" required maxLength={80}
              autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <div>
            <label htmlFor="reg-email">Email
              <input data-bare id="reg-email" name="email" type="email" required spellCheck={false}
                autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <EmailTypoHint value={email} onFix={setEmail} />
          </div>
          <label htmlFor="reg-phone">Phone number
            <input data-bare id="reg-phone" name="phone" type="tel" required
              autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>What you want to learn</legend>
        <div className="class-fields">
          <label htmlFor="reg-instrument">Instrument
            <select data-bare id="reg-instrument" name="instrument" required value={instrument ?? ""}
              onChange={(e) => setInstrument(e.currentTarget.value as PrimaryInstrument)}>
              <option value="" disabled>Choose instrument</option>
              {INSTRUMENTS.map(({ value, label }) => (
                <option key={value} value={value} disabled={INSTRUMENTS_COMING_SOON.has(value)}>
                  {label}{INSTRUMENTS_COMING_SOON.has(value) ? " (coming soon)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="reg-skill">Skill level
            <select data-bare id="reg-skill" name="skillLevel" required value={skillLevel ?? ""}
              onChange={(e) => setSkillLevel(e.currentTarget.value as SkillLevel)}>
              <option value="" disabled>Choose level</option>
              {SKILL_LEVELS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="class-wide" htmlFor="reg-notes">Goals or availability (optional)
            <textarea data-bare id="reg-notes" name="notes" value={notes} maxLength={1000}
              onChange={(e) => setNotes(e.target.value)} rows={3} />
          </label>
        </div>
      </fieldset>
      <TurnstileWidget action="class_form" onToken={setTurnstileToken} onState={setCaptchaState} resetKey={captchaReset} />

      {error && <p role="alert" className="text-small text-red-400">{error}</p>}

      <button
        type="submit"
        disabled={pending}
        className={buttonVariants({ variant: "primary", className: "flex w-full" })}
      >
        {submitting && <MorphingSquare size={14} className="mr-2 shrink-0" />}
        {submitting ? "Sending…" : "Send inquiry"}
      </button>

      {/* No account is created by this form (see ClassRegistration's own
          schema comment), so there's no consent checkbox to gate submission
          on the way /register does. This is a plain disclosure line, not a
          click-through, since a name/email/phone lead-capture form is still
          collecting real personal data from a visitor with nothing else on
          this page pointing them at how it's handled. */}
      <p className="text-center text-small text-slate-400">
        By submitting, you agree to our{" "}
        <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="text-slate-300 underline underline-offset-4 transition hover:text-slate-50">
          Privacy policy
        </Link>
        .
      </p>
    </form>
  );
}
