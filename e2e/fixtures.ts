import { execFileSync } from "node:child_process";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import type { BrowserContext } from "@playwright/test";

/** Throwaway database only: test-session.mjs refuses anything else. */
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? "";
const target = URL.parse(E2E_DATABASE_URL);
if (!target || !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) || !/verify|test/i.test(target.pathname) || target.searchParams.has("host")) {
  throw new Error("Set E2E_DATABASE_URL to a local test or verify database.");
}

export function makeSessionToken(email: string, opts: { onboarded?: boolean } = {}) {
  return execFileSync(process.execPath, ["scripts/rework/test-session.mjs", email, ...(opts.onboarded ? ["--onboarded"] : [])], {
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
    encoding: "utf8",
  }).trim();
}

export async function signInAs(context: BrowserContext, baseURL: string, email: string, opts: { onboarded?: boolean } = {}) {
  await context.addCookies([{ name: "next-auth.session-token", value: makeSessionToken(email, opts), url: baseURL }]);
}

export function db() {
  return new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });
}

export function uniqueEmail(tag: string) {
  return `rework.${tag}.${Date.now()}.${Math.floor(Math.random() * 1e4)}@example.test`;
}
