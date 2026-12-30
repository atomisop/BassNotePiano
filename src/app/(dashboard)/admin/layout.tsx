import "./studio.css";
import { AdminNewButton } from "@/components/admin/AdminNewButton";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { PersonSheetHost } from "@/components/admin/PersonSheet";
import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { AdminQuietButtons } from "@/components/admin/AdminQuietButtons";
import { AdminBarSlot } from "@/components/admin/AdminBarSlot";
import { AdminSectionTabs } from "@/components/admin/AdminNav";
import { getAdminNavBadges } from "@/lib/admin";
import { WideLayout } from "@/components/layout/PageLayouts";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/admin");
  if (session.user.role !== "ADMIN") redirect("/dashboard");

  const badges = await getAdminNavBadges().catch(() => ({}));

  return (
    <WideLayout>
      <div className="min-w-0">
        <AdminBarSlot>
          <AdminSectionTabs badges={badges} />
        </AdminBarSlot>
        <div data-admin-page>{children}</div>
        <AdminQuietButtons />
        {/* The sheet behind every student name on an admin screen (PersonLink). */}
        <PersonSheetHost />
        <AdminNewButton isOwner={isOwnerEmail(session.user.email)} />
      </div>
    </WideLayout>
  );
}
