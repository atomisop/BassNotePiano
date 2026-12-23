"use client";

import { MIN_PASSWORD_LENGTH, passwordRequirementError } from "@/lib/passwordRules";
import { EmailTypoHint } from "@/components/auth/EmailTypoHint";
import { PasswordStrength } from "@/components/ui/password-strength";
import { TurnstileWidget, type CaptchaState } from "@/components/security/TurnstileWidget";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { signOut, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { CheckIcon, XIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { fieldInvalid, fieldLabel } from "@/lib/form-styles";
import { useErrorShake } from "@/lib/useErrorShake";
import { FULL_NAME_MESSAGE, MAX_PERSON_NAME_LENGTH, hasFirstAndLastName } from "@/lib/studentName";
import { INSTRUMENT_INTENT_KEY, parseInstrumentIntent } from "@/lib/instrumentIntent";
import { loginHref } from "@/lib/inPlaceLinks";
import { safeCallbackPath } from "@/lib/safeRedirect";
import { AuthGlassCard } from "@/components/auth/AuthGlassCard";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { readSignupDraft, saveSignupClaim, saveSignupDraft } from "@/lib/signupDraft";

const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const cardVariants = {
  hidden: { opacity: 0, y: 20, scale: 0.97 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", bounce: 0, duration: 0.4 } },
};


function RegisterFormInner({ trialDays }: { trialDays: number | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const { data: session, status } = useSession();

  // Already signed in: nothing to create, go straight into the app.
  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.id) return;
    let cancelled = false;
    // Only a session the server still accepts counts (see the login page).
    fetch("/api/me/status", { cache: "no-store" })
      .then((res) => {
        if (cancelled) return;
        if (res.ok) router.replace("/dashboard");
        else void signOut({ redirect: false });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [status, session, router]);

  // Remember which instrument the visitor picked on the home page so setup can start with it chosen.
  // Only a validated value is stored; anything else clears an old one.
  useEffect(() => {
    try {
      const slug = searchParams.get("instrument");
      if (parseInstrumentIntent(slug)) window.sessionStorage.setItem(INSTRUMENT_INTENT_KEY, String(slug).trim().toLowerCase());
    } catch {
      /* storage can be blocked; setup then simply starts with nothing chosen */
    }
  }, [searchParams]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [password, setPassword] = useState("");
  // A field is checked when the person leaves it, in plain words beside it (audit P5-7: a one-word name and a malformed email said nothing).
  const [nameLeft, setNameLeft] = useState(false);
  const [emailLeft, setEmailLeft] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Honeypot, see /api/auth/register. Real visitors never see or fill it.
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const [captchaState, setCaptchaState] = useState<CaptchaState>("off");
  const shakeControls = useErrorShake(error);
  // After an error the message grows the form, which at 390px pushed "Create account" below the fold: bring the button back into view.
  const submitRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) submitRow.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);

  // Coming back from the "verify your email" screen (Back, or after a typo): the name and email they already typed are put back, so only
  // the password has to be entered again. Never the password itself. A value in the address bar (an invitation link) wins.
  useEffect(() => {
    const draft = readSignupDraft();
    if (!draft) return;
    setName((current) => current || draft.name);
    setEmail((current) => current || draft.email);
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    // A problem is shown under its own field and the field gets focus (friction #188), not only in a line by the button.
    const focusField = (id: string) => document.getElementById(id)?.focus();
    if (!hasFirstAndLastName(name)) {
      setNameLeft(true);
      if (!name.trim()) setError(FULL_NAME_MESSAGE);
      focusField("name");
      return;
    }
    // The form is noValidate (only the app's own messages show, never the browser's bubble), so the email is checked here.
    if (!LOOKS_LIKE_EMAIL.test(email.trim())) {
      setEmailLeft(true);
      if (!email.trim()) setError("Enter an email address like name@example.com.");
      focusField("email");
      return;
    }
    const passwordError = passwordRequirementError(password);
    if (passwordError) {
      setError(passwordError);
      focusField("password");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      focusField("confirmPassword");
      return;
    }

    // The check runs by itself in a second or two. If someone is quicker than that, say so instead of sending a request that is
    // certain to be refused ("Please complete the human check").
    if (captchaState !== "off" && !turnstileToken) {
      setError("One moment, we're finishing a quick human check. Tap Create account again in a second.");
      return;
    }

    setSubmitting(true);

    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, phone: "", noPhone: true, password, website, turnstileToken, ref: searchParams.get("ref") }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setError(body?.error ?? "Your account wasn't created. Try again.");
      setCaptchaReset((n) => n + 1);
      setSubmitting(false);
      return;
    }

    // Account exists but isn't usable yet, a verification code was just
    // emailed. Signing in happens at the end of that flow, not here.
    const created = await res.json().catch(() => null);
    saveSignupDraft({ name, email });
    // The proof that THIS browser chose the password, needed to finish signing up over an account that was started earlier.
    saveSignupClaim(created?.claim, email);
    const params = new URLSearchParams({ email, callbackUrl });
    if (created?.emailSent === false) params.set("sendFailed", "1");
    router.push(`/verify-email?${params}`);
  }

  return (
    <motion.div
      variants={cardVariants}
      // Drawn visible in the first HTML (no fade that waits for JavaScript).
      initial={false}
      animate="visible"
      className="w-full"
    >
      <AuthGlassCard>
      {/* The same title as every other sign-in screen, so moving between Log in and Create account changes the fields and nothing else. */}
      {/* Just the title (owner, 2026-11-15): the rules show up by the fields as they are typed (the password checklist, the name check). */}
      <AuthHeading title="Create your account">
        {trialDays ? `Start your ${trialDays}-day free trial.` : "Get your roadmap and schedule your first class."}
      </AuthHeading>
      {/^[A-Za-z0-9]{8}$/.test(searchParams.get("ref") ?? "") && (
        <p className="mt-3 text-small text-slate-300">A friend invited you. Start a 3 Month or 6 Month plan and you both get 10% off for 3 months.</p>
      )}

      <div className="mt-6">
        <GoogleSignInButton callbackUrl={safeCallbackPath(callbackUrl)} label="Sign up with Google" />
      </div>

      <motion.form method="post" noValidate onSubmit={handleSubmit} animate={shakeControls} className="space-y-4">
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="reg-hp">Leave this empty</label>
        <input id="reg-hp" name="bn_trap_x7" type="text" tabIndex={-1} autoComplete="off" data-lpignore="true" data-1p-ignore data-form-type="other" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>
        <div>
          <Label htmlFor="name" className={fieldLabel}>
            Full name
          </Label>
          <Input
            id="name"
            type="text"
            autoComplete="name"
            placeholder="First and last name"
            maxLength={MAX_PERSON_NAME_LENGTH}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setNameLeft(true)}
            aria-invalid={nameLeft && name.trim().length > 0 && !hasFirstAndLastName(name)}
            aria-describedby={nameLeft && name.trim().length > 0 && !hasFirstAndLastName(name) ? "name-check" : undefined}
          />
          {nameLeft && name.trim().length > 0 && !hasFirstAndLastName(name) && (
            <p id="name-check" className="mt-1.5 text-small text-red-400">{FULL_NAME_MESSAGE}</p>
          )}
        </div>
        <div>
          <Label htmlFor="email" className={fieldLabel}>
            Email
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setEmailLeft(true)}
            aria-invalid={emailLeft && email.trim().length > 0 && !LOOKS_LIKE_EMAIL.test(email.trim())}
            aria-describedby={emailLeft && email.trim().length > 0 && !LOOKS_LIKE_EMAIL.test(email.trim()) ? "email-check" : undefined}
          />
          {emailLeft && email.trim().length > 0 && !LOOKS_LIKE_EMAIL.test(email.trim()) && (
            <p id="email-check" className="mt-1.5 text-small text-red-400">Enter an email address like name@example.com.</p>
          )}
          <EmailTypoHint value={email} onFix={setEmail} />
        </div>
        <div>
          <Label htmlFor="password" className={fieldLabel}>
            Password
          </Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            // The password cannot be copied out, so the second box is really typed (owner, 2026-11-15).
            onCut={(e) => e.preventDefault()}
            required
            minLength={MIN_PASSWORD_LENGTH}
            aria-invalid={Boolean(error)}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            className={cn(error && fieldInvalid)}
          />
          {/* Live while typing: the strength bars and the requirements, from the same rules the server enforces. */}
          {password.length > 0 && <PasswordStrength value={password} className="mt-3" />}
        </div>
        <div>
          <Label htmlFor="confirmPassword" className={fieldLabel}>
            Confirm password
          </Label>
          <PasswordInput
            id="confirmPassword"
            // Paste and password-manager autofill are allowed (docs/FRICTIONS.md #4); the match line below catches a typo.
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            aria-invalid={Boolean(error)}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setError(null);
            }}
            className={cn(error && fieldInvalid)}
          />
          {confirmPassword.length > 0 && (
            <p className={`mt-1.5 flex items-center gap-1.5 text-small ${password === confirmPassword ? "text-slate-50" : "text-slate-500"}`}>
              {password === confirmPassword ? <CheckIcon size={11} /> : <XIcon size={11} className="opacity-60" />}
              {password === confirmPassword ? "Passwords match" : "Passwords don't match yet"}
            </p>
          )}
        </div>


        <TurnstileWidget action="signup" onToken={setTurnstileToken} onState={setCaptchaState} resetKey={captchaReset} />

        {error && (
          <p role="alert" className="text-small text-red-400">
            {error}
            {error.startsWith("An account with that email already exists") && (
              <>
                {" "}
                <Link href={`/login?${new URLSearchParams({ email, callbackUrl: safeCallbackPath(callbackUrl) })}`} className="font-medium underline">
                  Log in
                </Link>
              </>
            )}
          </p>
        )}

        <div ref={submitRow} className="scroll-mb-6">
          <Button type="submit" loading={submitting} disabled={captchaState === "blocked"} className="w-full">
            {submitting ? "Creating account…" : "Create account"}
          </Button>
        </div>
        {/* One quiet line instead of a checkbox: creating the account is agreeing to the terms. */}
        <p className="text-center text-caption text-slate-500">
          By creating an account you agree to the{" "}
          <Link href="/terms" target="_blank" className="underline decoration-slate-500 underline-offset-2 transition hover:text-slate-50">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="underline decoration-slate-500 underline-offset-2 transition hover:text-slate-50">
            Privacy policy
          </Link>
          .
        </p>
      </motion.form>

      <p className="mt-6 text-center text-small text-slate-500">
        Have an account already?{" "}
        <Link href={loginHref(callbackUrl)} className="font-medium text-slate-300 underline decoration-slate-500 underline-offset-4 transition hover:text-slate-50">
          Log in
        </Link>
      </p>
      </AuthGlassCard>
    </motion.div>
  );
}

export function RegisterForm({ trialDays }: { trialDays: number | null }) {
  return (
    <Suspense fallback={null}>
      <RegisterFormInner trialDays={trialDays} />
    </Suspense>
  );
}
