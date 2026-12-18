import Link from "next/link";
import { CLASS_MINUTES } from "@/lib/classCreditPricing";
import { DEFAULT_PUBLIC_POLICY, formatPolicyPrice, hoursPhrase, trialLengthAdjective, type PublicPolicy } from "@/lib/publicPolicyRules";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";

// The owner's numbers (extra class price, cancel cutoff, trial) come from the settings through `policy`; never write them here.
const faqs = (policy: PublicPolicy) => [
  {
    q: "Can I start as a beginner?",
    a: "Yes. Start with the notes on your instrument, learn the major and minor scales, then put those patterns to work in Ethiopian music.",
  },
  {
    q: "Which instruments can I learn?",
    a: "Piano, guitar, and bass share the same curriculum. Switch between the keyboard and fretboard in any lesson.",
  },
  {
    q: "Can I buy the curriculum without live classes?",
    a: `No. The curriculum comes with live classes. Your teacher opens it one scale at a time as you progress, so you always learn each scale with guidance.${
      policy.trialEnabled ? ` Every new account gets a ${trialLengthAdjective(policy.trialDays)} free trial of the first lessons.` : ""
    }`,
  },
  {
    q: "How do live lessons work?",
    a: `You meet your teacher on Discord for ${CLASS_MINUTES} minutes each week. Choose an open time and we’ll reserve it for you every week. Extra classes cost ${formatPolicyPrice(policy.extraClassCents)} each, subject to availability.`,
  },
  {
    q: "How often am I billed?",
    a: "You pay by Zelle every 28 days. Each payment covers four weekly classes.",
  },
  {
    q: "Can I cancel a booked lesson?",
    a: `Cancel or reschedule at least ${hoursPhrase(policy.cancelCutoffHours)} before class to keep your credit. After that, message your teacher to discuss your options.`,
  },
  {
    q: "Can I try the community before paying for anything?",
    a: "Yes. Join our Discord for free to ask questions and meet other students.",
  },
];

export function FAQ({ policy = DEFAULT_PUBLIC_POLICY }: { policy?: PublicPolicy }) {
  const FAQS = faqs(policy);
  return (
    <section id="faq" className="site-frame public-section" aria-labelledby="faq-title">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="min-w-0 md:col-span-5">
            <h2 id="faq-title" className="site-heading">Common questions</h2>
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
      </div>
    </section>
  );
}
