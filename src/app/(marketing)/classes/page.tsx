import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { pageMetadata } from "@/lib/site";
import { CLASS_MINUTES } from "@/lib/classCreditPricing";
import { getPublicTeacher } from "@/lib/publicTeacher";
import { MarketingNav } from "@/components/marketing/MarketingNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { TeacherIntro } from "@/components/marketing/TeacherIntro";
import { ArrowRight } from "@/components/ui/appIcons";
import { ClassRegistrationForm } from "./ClassRegistrationForm";

export const metadata: Metadata = pageMetadata({
  title: "Ask about lessons",
  description: "Talk with a teacher about weekly piano, guitar or bass lessons on Discord. All levels are welcome.",
  path: "/classes",
});

export default async function ClassesPage() {
  const teacher = await getPublicTeacher();
  return (
    <div className="relative min-h-screen">
      <MarketingNav />
      <main id="main-content" tabIndex={-1} className="site-frame site-page class-page">
        <header className="site-intro">
          <h1>Ask about lessons</h1>
          <p>We meet for {CLASS_MINUTES} minutes a week on Discord. Tell us what you play and when you’re free. A teacher will follow up by email or phone.</p>
          <Link href="/pricing" className="site-link">Compare plans <ArrowRight size={17} aria-hidden /></Link>
        </header>
        <div className="class-contact">
          <ClassRegistrationForm />
        </div>
        <div className="class-photo">
          {teacher ? <TeacherIntro teacher={teacher} /> : (
            <Image src="/brand/instruments/keys.webp" alt="" width={900} height={506} sizes="(min-width: 940px) 40vw, 0px" />
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
