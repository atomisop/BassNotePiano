"use client";

import { PAYMENT_LOCKED_CODE, PAYMENT_LOCKED_PATH } from "@/lib/paymentLockCodes";
import { useEffect, useState, type FormEvent } from "react";
import { safeCallbackPath } from "@/lib/safeRedirect";
import { registerHref } from "@/lib/inPlaceLinks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { BANNED_ERROR_CODE, BANNED_MESSAGE } from "@/lib/ban";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { fieldInvalid, fieldLabel } from "@/lib/form-styles";
import { useErrorShake } from "@/lib/useErrorShake";
import { loginStepOneAction, requestLoginCodeAction } from "@/app/(auth)/login/actions";
import { startNavigation } from "@/lib/navigationState";
import { CHUNKED_CODE_LENGTH, chunkCode } from "@/lib/codeChunks";
import { saveSignupClaim } from "@/lib/signupDraft";

/**
 * The email-and-password login form of the /login page (there is no slide-over Log in panel any more: every "Log in" link opens
 * /login?callbackUrl=<the page it was on>). Email and password sit on one screen (a two-step "email first" form breaks password
 * managers), with the right autocomplete hints so a saved login fills in with one tap. After signing in it goes to `callbackUrl`.
 */
/** A sign-in error in red; the ban notice gets a stronger red box so it cannot be missed. */
function FormError({ message }: { message: string }) {
  if (message === BANNED_MESSAGE) {
    return (
      <p role="alert" className="rounded-xl bg-red-500/12 px-4 py-3 text-small font-semibold text-red-400">
        {message}
      </p>
    );
  }
  return (
    <p role="alert" className="text-small text-red-400">
      {message}
    </p>
  );
}

export function LoginForm({ callbackUrl, initialEmail = "" }: { callbackUrl: string; initialEmail?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Do not allow a native form submission before React has attached the handler.
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Admins with two-step sign-in on are asked for a code after the right password.
  const [needsSecondStep, setNeedsSecondStep] = useState(false);
  const [secondStep, setSecondStep] = useState("");
  const shakeControls = useErrorShake(error);

  // "Email me a code instead": enter your email, we send a 6-digit code, type
  // it in. No password needed.
  const [method, setMethod] = useState<"password" | "code">("password");
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  // A computer gets the cursor in the email field right away. A phone does not: focusing on
  // load opens the keyboard and shoves the page up before anyone has touched it.
  useEffect(() => {
    setReady(true);
    if (window.matchMedia("(pointer: fine)").matches) document.getElementById("email")?.focus();
  }, []);

  function finishLogin() {
    // Logged in means into the signed-in app: a plain "/" callback goes to the dashboard. Only a real in-app destination (a
    // relative path) is kept.
    const safe = safeCallbackPath(callbackUrl);
    const target = safe === "/" ? "/dashboard" : safe;
    startNavigation();
    router.push(target);
    router.refresh();
  }

  async function handleSendCode(e?: FormEvent) {
    e?.preventDefault();
    if (!email.trim() || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await requestLoginCodeAction(email);
      setCodeSent(true);
      setCode("");
      setResendIn(30);
    } catch {
      setError("Couldn't send the code. Check your connection and try again.");
    }
    setSubmitting(false);
  }

  async function submitCode(value: string) {
    if (value.length !== 6 || submitting) return;
    setError(null);
    setSubmitting(true);
    const result = await signIn("credentials", { email, code: value, redirect: false });
    if (result?.error) {
      if (result.error === PAYMENT_LOCKED_CODE) return window.location.assign(PAYMENT_LOCKED_PATH);
      setError(result.error === BANNED_ERROR_CODE ? BANNED_MESSAGE : "That code didn't work. Check it and try again, or request a new one.");
      setCode("");
      setSubmitting(false);
      return;
    }
    finishLogin();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const result = await loginStepOneAction(email, password, needsSecondStep ? secondStep : undefined);

    if (!result.ok) {
      if (result.error === PAYMENT_LOCKED_CODE) return window.location.assign(PAYMENT_LOCKED_PATH);
      setError(result.error);
      setSubmitting(false);
      // The button was disabled while it checked, so focus had fallen to the page: put it back in the password box to try again
      // (keyboard pass, audit 2026-11-29). The error itself is read out by its role="alert".
      requestAnimationFrame(() => document.getElementById("password")?.focus());
      return;
    }

    if ("needsSecondStep" in result) {
      setNeedsSecondStep(true);
      setSubmitting(false);
      return;
    }

    if (result.needsEmailVerification) {
      // The right password was typed here, so this browser keeps it through the confirmation (see pendingSignup.ts).
      saveSignupClaim(result.claim, email);
      const params = new URLSearchParams({ email, callbackUrl });
      router.push(`/verify-email?${params}`);
      return;
    }

    const signInResult = await signIn("credentials", { email, code: result.autoCode, secondStep: needsSecondStep ? secondStep : undefined, redirect: false });
    if (signInResult?.error) {
      if (signInResult.error === PAYMENT_LOCKED_CODE) return window.location.assign(PAYMENT_LOCKED_PATH);
      setError(signInResult.error === BANNED_ERROR_CODE ? BANNED_MESSAGE : "Signing in didn't go through. Try again.");
      setSubmitting(false);
      return;
    }

    finishLogin();
  }

  if (method === "code") {
    const emailId = "code-email";
    const codeId = "code";
    return (
      <>
        <motion.div animate={shakeControls} className="space-y-4">
          {!codeSent ? (
            <form method="post" onSubmit={handleSendCode} className="space-y-4">
              <div>
                <Label htmlFor={emailId} className={fieldLabel}>
                  Email
                </Label>
                <Input
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                />
              </div>
              {error && (
                <FormError message={error} />
              )}
              <Button type="submit" loading={submitting} className="cta-sheen w-full">
                {submitting ? "Sending…" : "Email me a code"}
              </Button>
            </form>
          ) : (
            <form method="post"
              onSubmit={(e) => {
                e.preventDefault();
                void submitCode(code);
              }}
              className="space-y-4"
            >
              <p className="text-small text-slate-400">
                If <span className="text-slate-200">{email.trim()}</span> has an account, a code is on its way. Nothing
                after a minute? Check spam, or{" "}
                <Link href={registerHref(callbackUrl)} className="font-medium text-slate-300 underline decoration-slate-500 underline-offset-4 transition hover:text-slate-50">
                  create an account
                </Link>
                .
              </p>
              <div>
                <Label htmlFor={codeId} className={fieldLabel}>
                  6-digit code
                </Label>
                <Input
                  id={codeId}
                  name="one-time-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9 ]*"
                  maxLength={CHUNKED_CODE_LENGTH}
                  required
                  autoFocus
                  aria-invalid={Boolean(error)}
                  value={chunkCode(code)}
                  onChange={(e) => {
                    const next = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setCode(next);
                    setError(null);
                    if (next.length === 6) void submitCode(next);
                  }}
                  className={cn("text-center tracking-[0.4em]", error && fieldInvalid)}
                />
              </div>
              {error && (
                <FormError message={error} />
              )}
              <Button type="submit" loading={submitting} disabled={code.length !== 6} className="w-full">
                {submitting ? "Logging in…" : "Log in"}
              </Button>
              <div className="flex items-center justify-between text-small">
                <button
                  type="button"
                  disabled={resendIn > 0 || submitting}
                  onClick={() => void handleSendCode()}
                  className="tap text-slate-400 transition hover:text-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resendIn > 0 ? `Send again in ${resendIn}s` : "Send a new code"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCodeSent(false);
                    setCode("");
                    setError(null);
                  }}
                  className="tap text-slate-400 transition hover:text-slate-50"
                >
                  Different email
                </button>
              </div>
            </form>
          )}
        </motion.div>

        <button
          type="button"
          onClick={() => {
            setMethod("password");
            setError(null);
          }}
          className="tap mt-5 block w-full text-center text-small text-slate-400 transition hover:text-slate-50"
        >
          Use my password instead
        </button>

        <p className="mt-4 text-center text-small text-slate-500">
          New here?{" "}
          <Link href={registerHref(callbackUrl)} className="font-medium text-slate-300 underline decoration-slate-500 underline-offset-4 transition hover:text-slate-50">
            Create an account
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <motion.form method="post" onSubmit={handleSubmit} animate={shakeControls} className="space-y-4">
        <div>
          <Label htmlFor={"email"} className={fieldLabel}>
            Email
          </Label>
          <Input
            id={"email"}
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            required
            aria-invalid={Boolean(error)}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            className={cn(error && fieldInvalid)}
          />
        </div>
        {/* "Forgot?" comes after the field in the page order (Tab goes Email, Password, then Forgot?) but sits top right beside the label
            (audit P5-10: it came between the two fields). */}
        <div className="relative">
          <div className="mb-1 flex items-baseline justify-between">
            <Label htmlFor={"password"} className={fieldLabel}>
              Password
            </Label>
          </div>
          <PasswordInput
            id={"password"}
            name="password"
            autoComplete="current-password"
            required
            aria-invalid={Boolean(error)}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            className={cn(error && fieldInvalid)}
          />
          <Link href="/forgot-password" className="hit-slop absolute right-0 top-0 inline-flex h-5 items-center text-small text-slate-500 transition hover:text-slate-50">
            Forgot?
          </Link>
        </div>

        {needsSecondStep && (
          <div>
            <Label htmlFor={"second-step"} className={fieldLabel}>
              Authenticator code
            </Label>
            <Input
              id={"second-step"}
              name="one-time-code"
              autoComplete="one-time-code"
              autoFocus
              required
              placeholder="6 digits, or a backup code"
              value={secondStep}
              onChange={(e) => {
                setSecondStep(e.target.value);
                setError(null);
              }}
            />
            <p className="mt-1 text-small text-slate-500">Open your authenticator app. Lost your phone? Type one of your backup codes instead.</p>
          </div>
        )}

        {error && (
          <FormError message={error} />
        )}

        <Button type="submit" loading={submitting} disabled={!ready} className="cta-sheen w-full">
          {submitting ? "Logging in…" : "Log in"}
        </Button>
      </motion.form>

      <button
        type="button"
        onClick={() => {
          setMethod("code");
          setCodeSent(false);
          setError(null);
        }}
        className="tap mt-3 block w-full text-center text-small text-slate-400 transition hover:text-slate-50"
      >
        Email me a code instead
      </button>

      <p className="mt-6 text-center text-small text-slate-500">
        New here?{" "}
        <Link href={registerHref(callbackUrl)} className="font-medium text-slate-300 underline decoration-slate-500 underline-offset-4 transition hover:text-slate-50">
          Create an account
        </Link>
      </p>
    </>
  );
}
