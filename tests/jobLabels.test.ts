import { describe, expect, it } from "vitest";
import { JOB_LABELS, jobLabel } from "@/lib/jobLabels";
import { JOB_MAX_SILENCE_HOURS } from "@/lib/jobRun";

describe("job labels", () => {
  it("names every watched task in plain words", () => {
    for (const name of Object.keys(JOB_MAX_SILENCE_HOURS)) expect(JOB_LABELS[name], name).toBeTruthy();
    expect(jobLabel("payment-plan-installments")).toBe("Send bills");
  });
  it("falls back to the code name for a task with no label", () => {
    expect(jobLabel("something-new")).toBe("something-new");
  });
});
