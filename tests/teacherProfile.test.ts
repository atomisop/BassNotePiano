import { describe, expect, it } from "vitest";
import { SETTING_BY_KEY, serializeSetting } from "@/lib/siteSettingsDefs";
import { teacherProfile, videoLink } from "@/lib/teacherProfile";
import { needsReview } from "@/lib/settingGroups";

const draft = {
  "teacher.name": "  Example Teacher ",
  "teacher.introduction": "  A lesson in D.  ",
  "teacher.performance": "https://youtu.be/1X_Tp9nw-6F?si=tracking",
};

describe("Public teacher profile", () => {
  it("requires an explicit decision to make drafts public", () => {
    expect(SETTING_BY_KEY["teacher.visible"].default).toBe(false);
    expect(needsReview("teacher.visible")).toBe(true);
    expect(teacherProfile(draft)).toBeNull();
    expect(teacherProfile({ ...draft, "teacher.visible": "true" })).toBeNull();
    expect(teacherProfile({ ...draft, "teacher.visible": false })).toBeNull();
    expect(teacherProfile(draft, true)).toEqual({
      name: "Example Teacher", introduction: "A lesson in D.",
      performance: "https://www.youtube.com/watch?v=1X_Tp9nw-6F",
    });
  });

  it("never renders a partial profile and never includes private settings", () => {
    const on = { ...draft, "teacher.visible": true, "booking.pausedMessage": "Internal" };
    expect(teacherProfile({ ...on, "teacher.name": " " })).toBeNull();
    expect(teacherProfile({ ...on, "teacher.introduction": "" })).toBeNull();
    expect(teacherProfile({ ...on, "teacher.performance": "" })).toEqual({
      name: "Example Teacher", introduction: "A lesson in D.", performance: null,
    });
  });

  it("normalizes a single secure video link and removes tracking arguments", () => {
    const def = SETTING_BY_KEY["teacher.performance"];
    expect(serializeSetting(def, "")).toBe("");
    for (const url of [draft["teacher.performance"], "https://youtube.com/shorts/1X_Tp9nw-6F?t=30", "https://m.youtube.com/watch?x=one&v=1X_Tp9nw-6F"]) {
      expect(serializeSetting(def, url)).toBe("https://www.youtube.com/watch?v=1X_Tp9nw-6F");
    }
    for (const url of ["https://youtu.be/a", "http://youtu.be/1X_Tp9nw-6F", "https://youtube.com.example.com/watch?v=1X_Tp9nw-6F", "https://youtube.com/@channel", "javascript:alert(1)", "https://user@example.org@youtu.be/1X_Tp9nw-6F"]) {
      expect(videoLink(url)).toBeNull();
      expect(() => serializeSetting(def, url)).toThrow();
    }
  });
});
