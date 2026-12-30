import { describe, expect, it } from "vitest";
import { buildInsights, type InsightInputs } from "@/lib/adminInsightsRules";

const quiet: InsightInputs = {
  scales: [],
  lessons: [],
  practice: { learners: 0, practicedThisWeek: 0, practicedLastWeek: 0 },
  classes: { held: 0, present: 0, noShow: 0, unmarked: 0, canceledByStudent: 0 },
  atom: { up: 0, down: 0, handoffs: 0 },
  trials: { started: 0, startedPlan: 0 },
  plans: { active: 0, overdue: 0 },
};

const scale = (over: Partial<InsightInputs["scales"][number]>) => ({
  code: "Scale 2",
  title: "Natural Minor",
  href: "/admin/data?tab=scales",
  unlocked: 0,
  completed: 0,
  stalled: 0,
  quizTakers: 0,
  quizFirstTryPassed: 0,
  ...over,
});

describe("buildInsights", () => {
  it("says nothing when there is too little data", () => {
    expect(buildInsights(quiet)).toEqual([]);
    expect(buildInsights({ ...quiet, scales: [scale({ unlocked: 2, stalled: 2 })] })).toEqual([]);
  });

  it("names the scale with the largest share of stalled students", () => {
    const found = buildInsights({ ...quiet, scales: [scale({ code: "Scale 1", unlocked: 10, stalled: 2 }), scale({ code: "Scale 3", unlocked: 5, stalled: 4 })] });
    expect(found.map((f) => f.id)).toEqual(["stall:Scale 3"]);
    expect(found[0].tone).toBe("fix");
    expect(found[0].evidence).toContain("4 of 5 students (80%)");
  });

  it("flags a quiz most people fail the first time", () => {
    const found = buildInsights({ ...quiet, scales: [scale({ quizTakers: 6, quizFirstTryPassed: 1 })] });
    expect(found[0].id).toBe("quiz:Scale 2");
    expect(found[0].tone).toBe("fix");
  });

  it("compares practice with last week", () => {
    const drop = buildInsights({ ...quiet, practice: { learners: 10, practicedThisWeek: 3, practicedLastWeek: 8 } });
    expect(drop[0].id).toBe("practice:drop");
    // The finding offers its reminder in place, not on another page (T38).
    expect(drop[0].remind?.kind).toBe("atRisk");
    expect(drop[0].tryThis).not.toMatch(/Overview/);
    const good = buildInsights({ ...quiet, practice: { learners: 4, practicedThisWeek: 4, practicedLastWeek: 4 } });
    expect(good[0]).toMatchObject({ id: "practice:good", tone: "good" });
    expect(good[0].evidence).toContain("at least once in the last 7 days");
    expect(good[0].tryThis).toBeUndefined();
    expect(drop[0].link).toEqual({ href: "/admin/users?filter=idle", label: "View inactive students" });
    expect(drop[0].evidence).toContain("previous 7 days, 8 did (80%)");
  });

  it("names the destination without changing which reminders are available", () => {
    const found = buildInsights({
      ...quiet,
      classes: { held: 4, noShow: 0, present: 0, unmarked: 4, canceledByStudent: 0 },
      plans: { active: 5, overdue: 3 },
    });
    expect(found.find((i) => i.id === "classes:unmarked")?.link).toEqual({
      href: "/admin/schedule?view=TODAY", label: "View today’s classes",
    });
    expect(found.find((i) => i.id === "plans:overdue")).toMatchObject({
      link: { href: "/admin/payment-plans", label: "View payment plans" },
      remind: { kind: "overdue" },
    });
  });

  it("puts things to fix before things to watch before good news", () => {
    const found = buildInsights({
      ...quiet,
      practice: { learners: 4, practicedThisWeek: 4, practicedLastWeek: 4 },
      plans: { active: 10, overdue: 2 },
      trials: { started: 10, startedPlan: 1 },
    });
    expect(found.map((f) => f.tone)).toEqual(["fix", "watch", "good"]);
  });

  it("only counts no-shows among classes that were marked", () => {
    const found = buildInsights({ ...quiet, classes: { held: 10, present: 2, noShow: 2, unmarked: 6, canceledByStudent: 0 } });
    expect(found.map((f) => f.id)).toEqual(["classes:no-show", "classes:unmarked"]);
  });

  it("names the busiest and quietest times once there are enough classes to say", () => {
    const few = buildInsights({ ...quiet, hours: [{ label: "Tuesdays at 5 PM", classes: 2 }, { label: "Fridays at 4 PM", classes: 1 }] });
    expect(few.some((f) => f.id === "hours:busiest")).toBe(false);
    const found = buildInsights({ ...quiet, hours: [{ label: "Tuesdays at 5 PM", classes: 9 }, { label: "Fridays at 4 PM", classes: 2 }, { label: "Mondays at 6 PM", classes: 4 }] });
    const hours = found.find((f) => f.id === "hours:busiest")!;
    expect(hours.title).toBe("Your busiest time is Tuesdays at 5 PM");
    expect(hours.evidence).toContain("against 2 on Fridays at 4 PM");
    expect(hours.tryThis).toContain("Fridays at 4 PM");
  });

  it("says how long students stay, and warns when they leave within two cycles", () => {
    expect(buildInsights({ ...quiet, retention: { ended: 2, medianDays: 30 } }).some((f) => f.id === "retention:median")).toBe(false);
    const early = buildInsights({ ...quiet, retention: { ended: 5, medianDays: 30 } }).find((f) => f.id === "retention:median")!;
    expect(early.tone).toBe("watch");
    expect(early.tryThis).toBeTruthy();
    const long = buildInsights({ ...quiet, retention: { ended: 5, medianDays: 170 } }).find((f) => f.id === "retention:median")!;
    expect(long.tone).toBe("good");
    expect(long.title).toBe("Students who leave stay about 6 cycles");
  });
});

