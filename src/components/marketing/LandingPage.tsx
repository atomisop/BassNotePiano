import { MarketingNav } from "@/components/marketing/MarketingNav";
import type { TeacherProfile } from "@/lib/teacherProfile";
import { TeacherIntro } from "@/components/marketing/TeacherIntro";
import { Hero } from "@/components/marketing/Hero";
import { InstrumentPicker } from "@/components/marketing/InstrumentPicker";
import { Solution } from "@/components/marketing/Solution";
import { HowItWorks } from "@/components/marketing/HowItWorks";
import { Listen } from "@/components/marketing/Listen";
import type { PublicPolicy } from "@/lib/publicPolicyRules";
import { FAQ } from "@/components/marketing/FAQ";
import { FinalCTA } from "@/components/marketing/FinalCTA";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { ScrollToTopButton } from "@/components/marketing/ScrollToTopButton";

export function LandingPage({ policy, teacher, duet = false }: { policy?: PublicPolicy; teacher?: TeacherProfile | null; duet?: boolean }) {
  return (
    <div className="relative">
      <MarketingNav />

      {/* Skip-link target, see (marketing)/layout.tsx. tabIndex={-1} so
          focus actually lands here on activation; never in normal tab order
          otherwise. A real <main> now, not an empty placeholder div, axe's
          "region" check flagged every marketing page for having real content
          outside any landmark, since this id used to sit on an empty div
          instead of actually wrapping the content it pointed at. */}
      <main id="main-content" tabIndex={-1} className="outline-none">
        <Hero />
        <Listen key={duet ? "duet" : "opening"} startWithDuet={duet} />
        <InstrumentPicker />
        <div id="how-it-works" className="lesson-story site-frame public-section">
          <HowItWorks />
          <Solution />
        </div>
        {teacher && <div className="site-frame"><TeacherIntro teacher={teacher} /></div>}
        <FAQ policy={policy} />
        <FinalCTA />
      </main>

      <SiteFooter />
      <ScrollToTopButton />
    </div>
  );
}
