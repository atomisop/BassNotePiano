"use client";

import { ErrorScreen } from "@/components/ui/ErrorScreen";

/**
 * Catches an error in a route group's own LAYOUT (the signed-in shell, the admin shell), which that group's error.tsx cannot: a boundary
 * only guards what is below it. Without this, a failure there (the database not answering, for one) fell through to global-error, which
 * replaces the whole page and says "The app failed to start" (audit, 2026-11-29). This renders inside the root layout, so the theme and
 * fonts are still there.
 */
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // The app shell is gone here (it is what failed), so this supplies the side margins the shell normally gives a page.
  return (
    <main id="main-content" className="px-4 sm:px-6">
      <ErrorScreen error={error} reset={reset} where="Root" homeHref="/" homeLabel="Back to the homepage" />
    </main>
  );
}
