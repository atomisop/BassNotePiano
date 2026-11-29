"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

/**
 * Error boundary for the public site (home, classes, pricing, shop, terms, privacy). Without it an error on one of these pages fell
 * through to global-error, which replaces the whole page and says "The app failed to start" (audit, 2026-11-29).
 */
export default function MarketingError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // A marketing page brings its own <main> and margins, and this replaces the page, so it brings them too.
  return (
    <main id="main-content" className="px-6 pt-16">
      <ErrorScreen error={error} reset={reset} where="Marketing" homeHref="/" homeLabel="Back to the homepage" />
    </main>
  );
}
