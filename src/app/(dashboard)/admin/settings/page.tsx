import Link from "next/link";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { getAllSettings } from "@/lib/siteSettings";
import { CLIENT_SETTING_DEFS, SETTING_CATEGORIES } from "@/lib/siteSettingsDefs";
import { SettingsPanel } from "@/components/admin/SettingsPanel";
import { saveSettingAction, resetSettingAction } from "./actions";
import "./settings.css";

export const metadata = { title: "Studio settings" };

export default async function AdminSettingsPage() {
  const session = await getServerAuthSession();
  if (session?.user.role !== "ADMIN" || !isOwnerEmail(session.user.email)) {
    return (
      <div>
        <h1 className="admin-page-title text-hero">Studio settings</h1>
        <p className="text-body text-slate-400">Only the studio owner can change these settings.</p>
        <Link className="mt-4 inline-flex py-2 text-signal-fg" href="/admin/support">Open Inbox</Link>
      </div>
    );
  }

  const values = await getAllSettings();
  return (
    <SettingsPanel
      defs={CLIENT_SETTING_DEFS}
      categories={[...SETTING_CATEGORIES]}
      initial={Object.fromEntries(values)}
      onSave={saveSettingAction}
      onReset={resetSettingAction}
    />
  );
}
