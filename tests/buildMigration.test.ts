import { describe, expect, it } from "vitest";
import { shouldMigrate } from "../scripts/migrate-on-build.cjs";

describe("build migrations", () => {
  const db = { DATABASE_URL: "postgresql://localhost/test" };
  it("skips Netlify previews even with a database URL", () => {
    expect(shouldMigrate({ ...db, CONTEXT: "deploy-preview" })).toBe(false);
    expect(shouldMigrate({ ...db, NETLIFY_PREVIEW_SERVER: "true" })).toBe(false);
  });

  it("keeps explicit production, staging and CI migrations", () => {
    expect(shouldMigrate({ ...db, CONTEXT: "production" })).toBe(true);
    expect(shouldMigrate({ ...db, CONTEXT: "branch-deploy", BRANCH: "staging" })).toBe(true);
    expect(shouldMigrate(db)).toBe(true);
    expect(shouldMigrate({ CONTEXT: "production" })).toBe(false);
    expect(shouldMigrate({ DATABASE_URL: "" })).toBe(false);
  });
});
