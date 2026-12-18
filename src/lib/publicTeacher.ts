import { getAllSettings } from "@/lib/siteSettings";
import { teacherProfile } from "@/lib/teacherProfile";

export async function getPublicTeacher() {
  try {
    return teacherProfile(Object.fromEntries(await getAllSettings()));
  } catch {
    return null;
  }
}
