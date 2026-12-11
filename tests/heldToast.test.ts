import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The held (Undo) toast: what it says, how long its Undo stays in view and how long the toast itself stays (browser check, 2026-12-11).
const calls: Array<Record<string, unknown>> = [];
vi.mock("sileo", () => {
  const record = (state: string) => (opts: Record<string, unknown>) => {
    calls.push({ state, ...opts });
    return "sileo-default";
  };
  return { Toaster: () => null, sileo: { success: record("success"), error: record("error"), warning: record("warning"), info: record("info"), show: record("show"), dismiss: () => {} } };
});

beforeEach(() => {
  calls.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("toast.held", () => {
  it("keeps a mail action's Undo up for its whole 10 second hold and says so", async () => {
    const { toast, MAIL_HOLD_MS } = await import("@/components/ui/Toaster");
    const run = vi.fn(() => "ok");
    const p = toast.held("Skipping Mon, Dec 14", run, { mail: true });
    const shown = calls[0];
    expect(shown.description).toBe("Undo within 10 seconds.");
    expect((shown.autopilot as { collapse: number }).collapse).toBe(MAIL_HOLD_MS);
    // The toast outlives the hold, so the action's own result toast replaces it instead of leaving with it.
    expect(shown.duration as number).toBeGreaterThan(MAIL_HOLD_MS);
    await vi.advanceTimersByTimeAsync(MAIL_HOLD_MS - 1);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toEqual({ undone: false, value: "ok" });
  });

  it("runs nothing after Undo and says it was undone", async () => {
    const { toast } = await import("@/components/ui/Toaster");
    const run = vi.fn();
    const p = toast.held("Unlocking Parallel Minor", run);
    (calls[0].button as { onClick: () => void }).onClick();
    await expect(p).resolves.toEqual({ undone: true });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(run).not.toHaveBeenCalled();
    expect(calls.at(-1)?.description).toBe("Undone. Nothing changed.");
  });
});
