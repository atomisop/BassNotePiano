import Link from "next/link";
import { ArrowRight } from "@/components/ui/appIcons";
import { CLASS_MINUTES } from "@/lib/classCreditPricing";

const steps = [
  ["Pick a class time", "Your plan reserves the same day and time each week."],
  ["Meet your teacher", `Join a live ${CLASS_MINUTES}-minute class on Discord. Your teacher shows you what to play and listens as you try it.`],
  ["Practice between classes", "Your roadmap keeps your place. Your teacher opens the next scale when you’re ready."],
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-title">
      <div>
        <h2 id="how-title" className="site-heading">Your first week</h2>
        <ol>
          {steps.map(([title, detail], i) => (
            <li key={title}>
              <span aria-hidden>0{i + 1}</span>
              <div><h3>{title}</h3><p>{detail}</p></div>
            </li>
          ))}
        </ol>
        <Link className="site-link" href="/pricing">Compare plans <ArrowRight size={17} aria-hidden /></Link>
      </div>
    </section>
  );
}
