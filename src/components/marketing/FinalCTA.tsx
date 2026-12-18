"use client";

import Link from "next/link";
import { ArrowRight } from "@/components/ui/appIcons";
import { useSession } from "next-auth/react";

export function FinalCTA() {
  const { data: session } = useSession();
  const isLoggedIn = Boolean(session?.user);

  return (
    <section className="site-frame public-section join-section">
      <h2 className="site-heading">{isLoggedIn ? "Pick up where you left off." : "Ready to play?"}</h2>
      <Link className="site-action" href={isLoggedIn ? "/dashboard" : "/register"}>
        {isLoggedIn ? "Open dashboard" : "Start learning"} <ArrowRight size={18} aria-hidden />
      </Link>
    </section>
  );
}
