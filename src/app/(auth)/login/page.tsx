"use client";

import { Suspense } from "react";
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { LoginForm } from "@/components/auth/LoginForm";
import { GoogleRefusalNotice, GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { AuthGlassCard } from "@/components/auth/AuthGlassCard";
import { safeCallbackPath } from "@/lib/safeRedirect";
import { startNavigation } from "@/lib/navigationState";

function LoginCard() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const router = useRouter();
  const { data: session, status } = useSession();

  // Already signed in: this screen has nothing for you, go straight into the app. Checked
  // against the server's own view of the session, so a stale cookie cannot cause a loop.
  useEffect(() => {
    // An ended session can still read as "authenticated" with an empty user; only a real user id counts.
    if (status !== "authenticated" || !session?.user?.id) return;
    let cancelled = false;
    // Ask the server whether this session is still good. The browser's copy can outlive the account (deleted, banned,
    // demoted and signed out): without this check the app sends it to a page, the page sends it back here, and it loops.
    // A session the server no longer accepts is cleared, so the form shows and signing in again starts clean.
    fetch("/api/me/status", { cache: "no-store" })
      .then((res) => {
        if (cancelled) return;
        if (!res.ok) {
          void signOut({ redirect: false });
          return;
        }
        const safe = safeCallbackPath(callbackUrl);
        startNavigation();
        router.replace(safe === "/" ? "/dashboard" : safe);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [status, session, callbackUrl, router]);

  return <LoginCardView callbackUrl={callbackUrl} error={searchParams.get("error")} />;
}

// The card is in the first HTML, visible, with no fade that waits for JavaScript: the page's address is read after load
// (useSearchParams), so the Suspense fallback draws the same card with the default destination until then.
function LoginCardView({ callbackUrl, error }: { callbackUrl: string; error: string | null }) {
  return (
    <div className="w-full">
      <AuthGlassCard>
        <AuthHeading title="Log in">Pick up your roadmap right where you left it.</AuthHeading>
        <div className="mt-7">
          <GoogleRefusalNotice error={error} />
          <GoogleSignInButton callbackUrl={callbackUrl} />
          <LoginForm callbackUrl={callbackUrl} />
        </div>
      </AuthGlassCard>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginCardView callbackUrl="/dashboard" error={null} />}>
      <LoginCard />
    </Suspense>
  );
}
