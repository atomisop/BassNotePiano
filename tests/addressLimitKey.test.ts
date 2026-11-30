import { describe, expect, it } from "vitest";
import { addressLimitKey } from "@/lib/assistantInput";

describe("addressLimitKey", () => {
  it("keeps an IPv4 address as it is", () => {
    expect(addressLimitKey("203.0.113.7")).toBe("203.0.113.7");
    expect(addressLimitKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });
  it("groups every IPv6 address of one /64 into one key, however it is written", () => {
    const k = addressLimitKey("2001:db8:aa:1::1");
    expect(addressLimitKey("2001:0db8:00aa:0001:ffff:1:2:3")).toBe(k);
    expect(addressLimitKey("2001:DB8:AA:1:0:0:0:9")).toBe(k);
    expect(addressLimitKey("2001:db8:aa:2::1")).not.toBe(k);
    expect(addressLimitKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
  });
});
