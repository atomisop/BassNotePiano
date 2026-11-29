import { Card } from "@/components/ui/Card";
import { Lock } from "@/components/ui/appIcons";
import { ContactSupportButton } from "./ContactSupportButton";

export const metadata = { title: "Account locked", robots: { index: false } };

/**
 * Where an account locked for non-payment lands when it tries to sign in (paymentLock.ts). Public, because a locked
 * account has no session; it names nobody and shows nothing about any account.
 */
export default function AccountLockedPage() {
  return (
    <Card className="mx-auto max-w-md text-center">
      {/* A plain lock in a quiet circle: the red crossed-out face read as a punishment (audit P8, 2026-11-28). */}
      <span aria-hidden className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-50/8 text-slate-200">
        <Lock className="h-7 w-7" />
      </span>
      <h1 className="mt-4 text-title font-semibold text-slate-50">Your account is locked</h1>
      <p className="mt-2 text-body text-slate-300">
        A bill wasn&apos;t paid in time, so your account is locked for now. Message us and we&apos;ll help you sort it out and get back in.
      </p>
      <div className="mt-6 flex flex-col items-center gap-3">
        <ContactSupportButton />
        <a href="mailto:music@bassnotepiano.com" className="tap inline-flex items-center text-small text-slate-400 underline">
          Or email music@bassnotepiano.com
        </a>
      </div>
    </Card>
  );
}
