import { describe, expect, it } from "vitest";
import { waitWords, withWait } from "@/lib/rateLimit";

describe("a rate limit refusal says when to try again", () => {
  it("in plain words", () => {
    expect(waitWords(30_000)).toBe("about a minute");
    expect(waitWords(10 * 60_000)).toBe("about 10 minutes");
    expect(waitWords(60 * 60_000)).toBe("about an hour");
    expect(waitWords(150 * 60_000)).toBe("about 3 hours");
  });
  it("replacing a vague wait, and keeping a message that already names one", () => {
    expect(withWait("Too many tries. Please wait a while.", 60 * 60_000)).toBe("Too many tries. You can try again in about an hour.");
    expect(withWait(undefined, 15 * 60_000)).toBe("You're doing that too often. You can try again in about 15 minutes.");
    expect(withWait("Try again in 10 minutes.", 60 * 60_000)).toBe("Try again in 10 minutes.");
  });
});
