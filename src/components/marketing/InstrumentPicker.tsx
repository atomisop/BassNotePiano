import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "@/components/ui/appIcons";

const instruments = [
  { id: "piano", title: "Piano", art: "keys", description: "Play melodies and build chords with both hands." },
  { id: "guitar", title: "Guitar", art: "guitar", description: "Find familiar melodies across the fretboard." },
  { id: "bass", title: "Bass", art: "bass", description: "Connect each bass line to the pulse of the song." },
];

export function InstrumentPicker() {
  return (
    <section aria-labelledby="instrument-heading" id="instruments" className="site-frame instrument-picker">
      <div className="section-pair">
        <h2 id="instrument-heading" className="site-heading">Choose your instrument</h2>
        <Link className="site-link" href="/classes">Explore live classes <ChevronRight size={16} aria-hidden /></Link>
      </div>
      <div className="instrument-grid">
        {instruments.map(({ id, title, art, description }) => (
          <Link key={id} href={"/register?instrument=" + id} className="instrument-choice">
            <div className="instrument-cover">
              <Image sizes="(max-width: 740px) 96vw, (max-width: 1440px) 32vw, 440px" src={"/brand/instruments/" + art + ".webp"} alt="" width={1536} height={1024} loading="lazy" />
              <span className="instrument-jump"><ArrowUpRight size={20} aria-hidden /></span>
            </div>
            <h3>{title}</h3>
            <p>{description}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
