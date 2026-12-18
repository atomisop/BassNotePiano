import type { SettingValue } from "./siteSettingsDefs";

export type TeacherProfile = { name: string; introduction: string; performance: string | null };

// Accept a single public video. Strip playlists, time codes and referral parameters.
export function videoLink(input: string) {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    let id: string | null = null;
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname)) {
      if (url.pathname === "/watch") id = url.searchParams.get("v");
      else if (url.pathname.startsWith("/shorts/")) id = url.pathname.slice(8);
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? "https://www.youtube.com/watch?v=" + id : null;
  } catch {
    return null;
  }
}

export function teacherProfile(settings: Record<string, SettingValue>, preview = false): TeacherProfile | null {
  if (!preview && settings["teacher.visible"] !== true) return null;
  const field = (key: string) => typeof settings[key] === "string" ? settings[key].trim() : "";
  const name = field("teacher.name");
  const introduction = field("teacher.introduction");
  if (!name || !introduction) return null;
  return { name, introduction, performance: videoLink(field("teacher.performance")) };
}
