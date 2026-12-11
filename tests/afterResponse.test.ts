import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/reportError", () => ({ reportError: vi.fn() }));

import { runAfterResponse } from "@/lib/afterResponse";
import { reportError } from "@/lib/reportError";

describe("runAfterResponse (T2)", () => {
  it("outside a request (a scheduled job, a test) runs the work before it returns", async () => {
    const order: string[] = [];
    await runAfterResponse("test", async () => {
      order.push("work");
    });
    order.push("after");
    expect(order).toEqual(["work", "after"]);
  });
  it("reports a failure instead of throwing, since the money part already happened", async () => {
    await expect(runAfterResponse("boom", async () => Promise.reject(new Error("mail down")))).resolves.toBeUndefined();
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), "boom");
  });
});
