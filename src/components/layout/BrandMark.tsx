"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { isAdminPath } from "@/lib/adminNav";

export function BrandMark() {
  const admin = isAdminPath(usePathname());
  return (
    <Link href={admin ? "/admin" : "/dashboard"} className="mobile-brand"
      aria-label={admin ? "Admin overview" : "Bass Note Piano, home"}>
      <BrandLogo height={22} />
    </Link>
  );
}
