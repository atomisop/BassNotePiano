import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { AdminQuietButtons } from "@/components/admin/AdminQuietButtons";
import { AdminBarSlot } from "@/components/admin/AdminBarSlot";
import { AdminPhoneWhere, AdminSectionTabs, AdminSideRail } from "@/components/admin/AdminNav";
import { getAdminNavBadges } from "@/lib/admin";
import { WideLayout } from "@/components/layout/PageLayouts";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/admin");
  if (session.user.role !== "ADMIN") redirect("/dashboard");

  const badges = await getAdminNavBadges().catch(() => ({}));

  return (
    <WideLayout className="md:flex md:items-start md:gap-6">
      <AdminSideRail badges={badges} />
      <div className="min-w-0 flex-1">
        {/* The menu stays put on every admin screen and only the page under it scrolls (owner, 2026-10-31): the phone's "where you are"
            line and the section's tabs pin together as one heading, then the page's content starts right under them, with no title. */}
        <AdminBarSlot>
          <AdminPhoneWhere badges={badges} />
          <AdminSectionTabs badges={badges} />
        </AdminBarSlot>
        <div data-admin-page>{children}</div>
        <AdminQuietButtons />
      </div>
    </WideLayout>
  );
}
