"use client";

import { buttonVariants } from "@/components/ui/button";
import { MessageSquare } from "@/components/ui/appIcons";
import { toast } from "@/components/ui/Toaster";
import { signUpTextBody, smsHref } from "@/lib/signUpLink";

/**
 * When "Send sign-up link" could not email them, the same link to copy, and to text when there is a phone number (T21), so the job is
 * finished here instead of ending on "Try again later".
 */
export function SignUpLinkFallback({ link, phone, error }: { link: string; phone?: string | null; error: string }) {
  const sms = smsHref(phone, signUpTextBody(link));
  return (
    <div role="status" className="mt-2 grid gap-2 rounded-xl bg-slate-50/6 p-3">
      <p className="text-small text-slate-300">{error}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
          onClick={() =>
            navigator.clipboard
              .writeText(link)
              .then(() => toast.success("Link copied"))
              .catch(() => toast.warning("Could not copy. Select the link below."))
          }
        >
          Copy link
        </button>
        {sms && (
          <a href={sms} className={buttonVariants({ variant: "secondary", size: "sm", className: "gap-1.5" })}>
            <MessageSquare className="h-4 w-4" aria-hidden /> Text it
          </a>
        )}
      </div>
      <p className="break-all text-caption text-slate-500">{link}</p>
    </div>
  );
}
