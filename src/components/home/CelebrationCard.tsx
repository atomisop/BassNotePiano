"use client";

import { useLayoutEffect, useState } from "react";
import { PartyPopper, X } from "@/components/ui/appIcons";
import { Celebrate } from "@/components/ui/Celebrate";

const useBeforePaint = typeof window === "undefined" ? () => undefined : useLayoutEffect;

/**
 * A recent win (a new badge, a scale the teacher opened, a streak goal), shown once with a burst of confetti. It counts as seen the
 * first time it shows, so it does not come back on the next visit; closing it hides it at once.
 *
 * It is in the first HTML, so the page never moves when it arrives. For a win this device has already seen, a tiny script placed
 * just before it hides it before the first paint (a style rule, so React's own markup is not touched), and the card then leaves.
 */
export function CelebrationCard({ win, nonce }: { win: { key: string; title: string; detail: string }; nonce?: string }) {
  const storageKey = `bnp-celebrated-${win.key}`;
  const domId = `celebration-${win.key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const [shown, setShown] = useState(true);
  useBeforePaint(() => {
    try {
      if (window.localStorage.getItem(storageKey) === "1") setShown(false);
      else window.localStorage.setItem(storageKey, "1");
    } catch {
      // Storage blocked: it shows this visit; closing still hides it.
    }
  }, [storageKey]);

  if (!shown) return null;
  const close = () => {
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // Nothing to remember it in; it is still closed for now.
    }
    setShown(false);
  };
  const hideIfSeen = `try{if(localStorage.getItem(${JSON.stringify(storageKey)})==="1"){var s=document.createElement("style");s.textContent="#${domId}{display:none}";document.head.appendChild(s)}}catch(e){}`.replace(/</g, "\\u003c");
  return (
    <>
      <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: hideIfSeen }} />
      <div id={domId} role="status" className="relative flex items-start gap-3 rounded-card bg-signal/14 p-4 md:p-5">
        <Celebrate />
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-signal/20 text-signal-fg">
          <PartyPopper className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-slate-50">{win.title}</p>
          {win.detail && <p className="mt-0.5 text-small text-slate-300">{win.detail}</p>}
        </div>
        <button type="button" onClick={close} aria-label="Close" className="tap -m-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:text-slate-100">
          <X className="h-4 w-4" />
        </button>
      </div>
    </>
  );
}
