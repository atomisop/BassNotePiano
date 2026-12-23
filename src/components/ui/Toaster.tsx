"use client";

import { useEffect, useState } from "react";
import { Toaster as SileoToaster, sileo, type SileoOptions } from "sileo";

/**
 * Toast notifications, built on Sileo (gooey SVG body, spring physics).
 *
 * Sileo paints its toast body as an SVG `fill`, so the colour has to be a real
 * value, not a class. This app has several themes driven by the ramp in
 * themes.css, so the wrapper reads the live `--neu-base` from <html> and
 * hands Sileo that, and watches `data-theme` / `data-mode` so a theme switch
 * recolours the next toast. Text colours come from the rules in globals.css
 * (`[data-sileo-*]`), which use the same slate ramp as every other panel.
 *
 * Sileo has no green-for-success rule of its own to fight: its state colours
 * are overridden in globals.css to the app's (paper text for success, red for
 * errors), because green means "tap this" only.
 */
const FALLBACK_FILL = "rgb(20 17 15)";

function readToastFill(): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--neu-base").trim();
  return raw ? `rgb(${raw})` : FALLBACK_FILL;
}

export function Toaster() {
  const [fill, setFill] = useState(FALLBACK_FILL);

  useEffect(() => {
    const update = () => setFill(readToastFill());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-mode", "class"],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <SileoToaster
      // Top centre: Atom (bottom right) and the dock (bottom) both live at the
      // bottom of every screen, so a toast there would sit under them. It drops
      // just under the top bar (T37): over it, it covered the page path.
      position="top-center"
      offset={{ top: "calc(var(--bar-h, calc(env(safe-area-inset-top, 0px) + 4.25rem)) + 0.5rem)" }}
      options={{ fill }}
    />
  );
}

/**
 * Same call shape the app used with Sonner, `toast.error("Title", { description,
 * action: { label, onClick } })`, so call sites stay one line. Sileo's own
 * `sileo` object is exported for anything that needs `promise`.
 */
type ToastExtras = {
  description?: SileoOptions["description"];
  action?: { label: string; onClick: () => void };
  duration?: number | null;
};

/**
 * Sileo only stretches into its gooey two-part shape (a small title pill with the body hanging below it, joined by a blob neck)
 * when a toast has a body. A bare one-line toast stays a flat pill and never morphs. So a toast given only a message shows a
 * short label in the pill and the message as the body; one given its own description keeps its own title.
 */
/** How long an Undo toast waits before it goes away for good. */
export const UNDO_MS = 10000;

const PILL_LABEL = { success: "Done", error: "That didn't go through", warning: "Heads up", info: "Note" } as const;

/**
 * A toast for something the person just did (T37): the action is the title ("Adjusting credits") and the body says how long Undo
 * lasts, under the success check rather than the generic "Note" pill and its lifebuoy.
 */
function actionToast(title: string, button: { title: string; onClick: () => void }, options: { description?: SileoOptions["description"]; duration: number; holdMs: number }) {
  return sileo.success({
    title,
    description: options.description ?? `Undo within ${Math.round(options.holdMs / 1000)} seconds.`,
    duration: options.duration,
    // Undo stays in view for the whole hold: by default the toast folds its body (the Undo) away after 4 seconds, which left a 10 second
    // hold with no way to take it back for the last 6.
    autopilot: { collapse: options.holdMs },
    button,
  });
}

function withBody(kind: keyof typeof PILL_LABEL, title: string, description?: SileoOptions["description"]) {
  return description ? { title, description } : { title: PILL_LABEL[kind], description: title };
}

function show(kind: "success" | "error" | "warning" | "info") {
  return (title: string, extras: ToastExtras = {}) =>
    sileo[kind]({
      ...withBody(kind, title, extras.description),
      duration: extras.duration,
      button: extras.action ? { title: extras.action.label, onClick: extras.action.onClick } : undefined,
    });
}

/**
 * A toast that can be taken back: shows an Undo button for 5 seconds. Pass what to do on Undo; it is not called if the toast is
 * ignored. Use it for quick actions that are cheap to reverse (a removed item, a dismissed notice) instead of a confirm step.
 */
function undo(title: string, onUndo: () => void | Promise<void>, extras: Omit<ToastExtras, "action"> = {}) {
  const duration = extras.duration ?? UNDO_MS;
  return actionToast(title, { title: "Undo", onClick: () => void onUndo() }, { description: extras.description, duration: duration ?? UNDO_MS, holdMs: duration ?? UNDO_MS });
}

/** Emails go out 10 seconds after the click (the Undo button is still on screen for the first 5); everything else runs after 5. */
export const MAIL_HOLD_MS = 10000;
/** How long a held toast stays (without its Undo) after the hold ends, waiting for the action's own result toast to take its place. */
const HELD_TAIL_MS = 4000;

type HeldOptions = { mail?: boolean; description?: SileoOptions["description"] };
type HeldResult<T> = { undone: true } | { undone: false; value: T };

/**
 * For an action that cannot be reversed once it runs (a delete, a refund, an email). The real action is held back: Undo cancels it
 * (nothing ever happened), and doing nothing, or leaving the page, lets it run. Pass the action as `run`. Resolves `{ undone: true }`
 * if the person took it back, otherwise `{ undone: false, value }` with what the action returned (or throws what it threw), so a
 * caller can keep its own follow-up code. An action that sends an email (`mail: true`) is held 10 seconds instead of 5.
 */
function held<T>(title: string, run: () => T | Promise<T>, options: HeldOptions = {}): Promise<HeldResult<T>> {
  return new Promise((resolve, reject) => {
    let settled = false;
    // T2: until the action has really run, leaving the page asks first. A request sent while the page unloads can be dropped by the
    // browser (a credit grant left at "Applying..." never landed), so the warning stays up until the server has answered.
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    const done = () => window.removeEventListener("beforeunload", warn);
    const finish = () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", go);
    };
    const go = () => {
      if (settled) return;
      settled = true;
      finish();
      Promise.resolve()
        .then(run)
        .then(
          (value) => {
            done();
            resolve({ undone: false, value });
          },
          (err) => {
            done();
            reject(err);
          },
        );
    };
    // The toast stays up, and says so, for exactly as long as the action is held: a mail action held 10 seconds behind a toast that
    // said "5 seconds" and vanished left the person 5 seconds with nothing on screen and no Undo.
    const holdMs = options.mail ? MAIL_HOLD_MS : UNDO_MS;
    const timer = setTimeout(go, holdMs);
    // Closing the tab inside the window must not lose what the person asked for.
    window.addEventListener("pagehide", go);
    actionToast(
      title,
      {
        title: "Undo",
        onClick: () => {
          if (settled) return;
          settled = true;
          finish();
          done();
          // Replaces the "Skipping..." toast at once, so it never sits there for the rest of its time after it was taken back.
          sileo.success({ ...withBody("success", "Undone. Nothing changed."), duration: 2500 });
          resolve({ undone: true });
        },
      },
      // The toast outlives the hold by a little: every toast shares one slot, and a toast still leaving when the action's own follow-up
      // ("Skipped Mon, Dec 14. 1 credit back.") arrives takes that follow-up away with it. Still up, the follow-up simply replaces it.
      { description: options.description, duration: holdMs + HELD_TAIL_MS, holdMs },
    );
  });
}

/** Holds the whole step that follows: resolves true to carry on, or false if the person tapped Undo. For code that is awkward to wrap. */
async function hold(title: string, options: HeldOptions = {}): Promise<boolean> {
  const r = await held(title, () => true, options);
  return !r.undone;
}

/** `held` for something the screen already hid: runs `commit` after the hold, or `onUndo` if it was taken back. */
function deferred(title: string, commit: () => void | Promise<void>, onUndo: () => void, options: HeldOptions = {}) {
  void held(title, commit, options)
    .then((r) => {
      if (r.undone) onUndo();
    })
    .catch(() => {});
}

/**
 * One toast that follows a promise: a spinner while it runs, then success or the error. `error` may be a function of the thrown value.
 * Resolves to the promise's own result so the caller can keep using it.
 */
async function run<T>(
  work: Promise<T>,
  messages: { loading: string; success: string | ((value: T) => string); error?: string | ((err: unknown) => string) },
): Promise<T> {
  const id = sileo.show({ title: messages.loading, type: "loading", duration: null });
  try {
    const value = await work;
    sileo.dismiss(id);
    sileo.success(withBody("success", typeof messages.success === "function" ? messages.success(value) : messages.success));
    return value;
  } catch (err) {
    sileo.dismiss(id);
    const text = typeof messages.error === "function" ? messages.error(err) : (messages.error ?? "That didn't go through. Try again in a moment, and if it keeps happening, message us.");
    sileo.error(withBody("error", text));
    throw err;
  }
}

export const toast = {
  undo,
  held,
  hold,
  deferred,
  run,
  success: show("success"),
  error: show("error"),
  warning: show("warning"),
  info: show("info"),
  promise: sileo.promise,
  dismiss: sileo.dismiss,
  clear: sileo.clear,
};

export { sileo };
