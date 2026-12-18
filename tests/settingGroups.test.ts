import { describe, expect, it } from "vitest";
import { SETTING_BY_KEY, SETTING_CATEGORIES, SETTING_DEFS } from "@/lib/siteSettingsDefs";
import { displaySetting, matchesSetting, needsReview, settingSummary, SETTING_NAV, SETTING_SECTIONS } from "@/lib/settingGroups";

describe("Studio settings", () => {
  it("keeps every category and every setting reachable exactly once", () => {
    const ids = SETTING_NAV.flatMap((group) => group.areas);
    expect([...ids].sort()).toEqual(SETTING_CATEGORIES.map((c) => c.id).sort());
    for (const id of ids) {
      const keys = SETTING_SECTIONS[id].flatMap((block) => block.keys);
      expect([...keys].sort()).toEqual(SETTING_DEFS.filter((def) => def.category === id).map((def) => def.key).sort());
      for (const pair of SETTING_SECTIONS[id].filter((block) => block.pair)) {
        expect(pair.keys.slice(0, 2).map((key) => SETTING_BY_KEY[key].type)).toEqual(["number", "number"]);
      }
    }
  });

  it("finds folded controls by topic, label, search phrase and setting key", () => {
    const setting = SETTING_BY_KEY["booking.pausedMessage"];
    expect(matchesSetting(setting, "Booking", "message PAUSED")).toBe(true);
    expect(matchesSetting(setting, "Booking", "pause message")).toBe(true);
    expect(matchesSetting(setting, "Booking", "booking.pausedMessage")).toBe(true);
    expect(matchesSetting(setting, "Booking", "discord")).toBe(false);
  });

  it("shows units and zero values in context", () => {
    expect(displaySetting(SETTING_BY_KEY["booking.minNoticeHours"], 0)).toBe("None");
    expect(displaySetting(SETTING_BY_KEY["booking.horizonWeeks"], 1)).toBe("1 week");
    expect(displaySetting(SETTING_BY_KEY["discord.closeAfterMinutes"], 0)).toBe("0 minutes");
    expect(displaySetting(SETTING_BY_KEY["pricing.familyDiscountPercent"], 10)).toBe("10%");
    expect(displaySetting(SETTING_BY_KEY["payments.ignoreSenderNames"], "Example One, Example Two")).toBe("2 names");
  });

  it("summarizes saved policy without suggesting that every setting in the group is enabled", () => {
    const values = Object.fromEntries(SETTING_DEFS.map((def) => [def.key, def.default]));
    expect(settingSummary("booking", { ...values, "booking.requestMode": true })).toBe("By request");
    expect(settingSummary("booking", { ...values, "booking.requestMode": true, "booking.paused": true })).toBe("Paused");
    expect(settingSummary("trial", { ...values, "trial.enabled": false })).toBe("Trial off");
    expect(settingSummary("trial", { ...values, "trial.enabled": true, "trial.days": 1 })).toBe("1 day");
    expect(settingSummary("cancellation", { ...values, "cancel.cutoffHours": 0 })).toBe("No notice");
    expect(settingSummary("cancellation", { ...values, "cancel.studentCanCancel": false, "cancel.studentCanReschedule": false })).toBe("Teacher only");
    expect(settingSummary("teacher", { ...values, "teacher.visible": true, "teacher.name": "" })).toBe("Hidden");
    expect(settingSummary("payments", values)).toBeNull();
    for (const { id } of SETTING_CATEGORIES) expect(settingSummary(id, values) ?? "").not.toContain("undefined");
  });
  it("requires a deliberate choice before auto-approving money or sending texts", () => {
    for (const key of ["payments.emailAutoApprove", "payments.matchByAmount", "phone.verifyBySms"]) {
      expect(needsReview(key)).toBe(true);
    }
    expect(needsReview("reminders.adminDailySummary")).toBe(false);
  });
});
