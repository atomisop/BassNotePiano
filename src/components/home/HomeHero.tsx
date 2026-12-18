import type { PrimaryInstrument } from "@prisma/client";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { type HomePreview } from "@/lib/homePreview";
import { PreviewButton } from "./PreviewButton";

export function HomeHero({
  instrument,
  eyebrow,
  title,
  detail,
  actions,
  preview,
}: {
  instrument: PrimaryInstrument | null;
  eyebrow: string;
  title: string;
  detail?: string;
  actions: ReactNode;
  preview?: HomePreview;
}) {
  const voice = preview?.voice ?? instrument;
  const cover = voice === "GUITAR" ? "guitar" : voice === "BASS" ? "bass" : "keys";
  return (
    <section className="next-session" data-cover={cover}>
      <div className="session-top">
        <BrandLogo height={26} />
        <p className="session-label">{eyebrow}</p>
      </div>
      <div className="session-content">
        <div className="session-copy">
          <h2>{title}</h2>
          {detail && <p className="session-detail">{detail}</p>}
        </div>
        {preview && <PreviewButton key={cover + preview.pitches.join("-")} preview={preview} />}
      </div>
      <div className="session-actions">{actions}</div>
    </section>
  );
}
