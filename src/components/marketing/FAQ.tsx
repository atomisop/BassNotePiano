import Link from "next/link";
import { CLASS_MINUTES } from "@/lib/classCreditPricing";
import { DEFAULT_PUBLIC_POLICY, formatPolicyPrice, hoursPhrase, trialLengthAdjective, type PublicPolicy } from "@/lib/publicPolicyRules";
import { ScrollReveal } from "@/components/marketing/ScrollReveal";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { WordsPullUp } from "@/components/ui/words-pull-up";

// The owner's numbers (extra class price, cancel cutoff, trial) come from the settings through `policy`; never write them here.
const faqs = (policy: PublicPolicy) => [
  {
    q: "Do I need to already know music theory?",
    a: "No. The curriculum starts with a real Foundation stage, the diatonic scale, the chromatic scale, and the seven modes, before any scale-specific material.",
  },
  {
    q: "What instruments does this work for?",
    a: "Piano, guitar, and bass. It's the same curriculum for all three, correctly voiced for whichever one you're playing, and you can switch any time.",
  },
  {
    q: "Can I buy the curriculum without live classes?",
    a: `No. The curriculum comes with live classes. Your teacher opens it one scale at a time as you progress, so you always learn each scale with guidance.${
      policy.trialEnabled ? ` Every new account gets a ${trialLengthAdjective(policy.trialDays)} free trial of the first lessons.` : ""
    }`,
  },
  {
    q: "How do live lessons work?",
    a: `Every class is ${CLASS_MINUTES} minutes, one-on-one with your teacher, live on Discord. Start a Payment Plan (1 Month, 3 Months, or 6 Months, paid one Zelle installment every 28 days) and you pick your weekly day and time on a calendar of open spots. It is yours every week, booked for you automatically. Want more time? Book an extra class for ${formatPolicyPrice(policy.extraClassCents)} whenever there is an open spot. Family and friends learning together can start a group plan.`,
  },
  {
    q: "How often am I billed?",
    a: "Every 28 days, from one payment to the next. Each bill covers exactly 28 days and exactly 4 classes (your weekly class, four times), whatever the month. The price of each payment is the same every time.",
  },
  {
    q: "Can I cancel a booked lesson?",
    a: `Yes, you can cancel or change a class up to ${hoursPhrase(policy.cancelCutoffHours)} before it starts, and it stays on your account for you to rebook. Inside that window it can't be changed in the app since that time was held for you: please attend, or message us directly for a case-by-case call.`,
  },
  {
    q: "Can I try the community before paying for anything?",
    a: "Yes. The Discord server is open to join for free, ask questions, and see what practicing with other students actually looks like before you commit.",
  },
];

export function FAQ({ policy = DEFAULT_PUBLIC_POLICY }: { policy?: PublicPolicy }) {
  const FAQS = faqs(policy);
  return (
    <section className="px-2 sm:px-3">
      <div className="mx-auto max-w-[96rem] rounded-2xl bg-black px-6 py-16 md:rounded-3xl md:px-14 md:py-28">
        <ScrollReveal className="grid grid-cols-1 gap-12 md:grid-cols-12">
          <div className="min-w-0 md:col-span-5">
            <WordsPullUp
              text="Before you commit to anything."
              className="max-w-[12ch] text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-[1] tracking-display text-cream"
            />
          </div>

          <div className="min-w-0 md:col-span-7">
            <Accordion type="single" collapsible>
              {FAQS.map((item, i) => (
                <AccordionItem key={item.q} value={`item-${i}`} className="border-cream/15">
                  <AccordionTrigger className="text-left text-body font-medium text-cream no-underline hover:no-underline max-sm:pr-12">{item.q}</AccordionTrigger>
                  <AccordionContent className="text-small leading-relaxed text-cream/60">{item.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-1 text-small">
              <Link href="/pricing" className="tap inline-flex min-h-6 items-center text-cream/70 transition hover:text-cream">
                Full pricing
              </Link>
              <Link href="/terms" className="tap inline-flex min-h-6 items-center text-cream/70 transition hover:text-cream">
                Terms &amp; refund policy
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
