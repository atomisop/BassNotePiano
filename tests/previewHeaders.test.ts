import { afterEach, describe, expect, it, vi } from "vitest";
import config from "../next.config.mjs";

vi.mock("@sentry/nextjs/config", () => ({ withSentryConfig: (value: unknown) => value }));

const local = "http://localhost:3000";
async function policy(auth: string, site: string, host?: "NETLIFY" | "VERCEL") {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NETLIFY", host === "NETLIFY" ? "true" : undefined);
  vi.stubEnv("VERCEL", host === "VERCEL" ? "1" : undefined);
  vi.stubEnv("NEXTAUTH_URL", auth);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", site);
  const [siteHeaders] = await config.headers();
  return siteHeaders.headers.find(h => h.key === "Content-Security-Policy")!.value;
}

afterEach(() => { vi.unstubAllEnvs(); });

describe("the production preview in WebKit", () => {
  it("keeps the production restrictions on loopback except upgrading local HTTP assets", async () => {
    const hosted = await policy("https://school.test", "https://school.test");
    expect(hosted).toContain("upgrade-insecure-requests");
    expect(hosted).not.toContain("unsafe-eval");
    for (const origin of [local, "http://127.0.0.1:3307", "http://[::1]:3000"]) {
      expect(await policy(origin, origin)).toEqual(hosted.replace("; upgrade-insecure-requests", ""));
    }
  });

  it("retains HTTPS upgrades when the host, address or build settings differ", async () => {
    const lookalike = "http://localhost.school.test";
    for (const [auth, site] of [["", ""], [local, ""], [local, "http://localhost:80"], [lookalike, lookalike]]) {
      expect(await policy(auth, site)).toContain("upgrade-insecure-requests");
    }
    expect(await policy(local, local, "NETLIFY")).toContain("upgrade-insecure-requests");
    expect(await policy(local, local, "VERCEL")).toContain("upgrade-insecure-requests");
  });
});
