"use client";

import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";

/** "Go back" to the page the person was just on. Shown only when there is one (a link opened in a new tab has none). */
export function GoBackButton({ label = "Go back" }: { label?: string }) {
  // Decided after mounting, so the server's render and the first browser render agree.
  const [canGoBack, setCanGoBack] = useState(false);
  useEffect(() => setCanGoBack(window.history.length > 1), []);
  if (!canGoBack) return null;
  return (
    <button type="button" onClick={() => window.history.back()} className={buttonVariants({ variant: "secondary" })}>
      {label}
    </button>
  );
}
