"use client";

import { useState } from "react";
import { ChevronRight } from "@/components/ui/appIcons";

import { AtomHandoff } from "@/components/stageshow/scenes/AtomHandoff";
import { BookingHero } from "@/components/stageshow/scenes/BookingHero";
import { ParentPair } from "@/components/stageshow/scenes/ParentPair";
import { PhoneReminders } from "@/components/stageshow/scenes/PhoneReminders";
import { PracticeStreak } from "@/components/stageshow/scenes/PracticeStreak";
import { ScaleUnlock } from "@/components/stageshow/scenes/ScaleUnlock";

// Small illustrated demos (Stageshow scenes) of how the app works. Pure pictures: nothing here reads or writes real data.
const SCENES = [
  { id: "booking", title: "Booking a class", Scene: BookingHero },
  { id: "scale", title: "Scale progress", Scene: ScaleUnlock },
  { id: "streak", title: "Practice streaks", Scene: PracticeStreak },
  { id: "reminders", title: "Class reminders", Scene: PhoneReminders },
  { id: "parent", title: "Parent accounts", Scene: ParentPair },
  { id: "atom", title: "Contacting support", Scene: AtomHandoff },
] as const;

export function SeeItWork() {
  const [current, setCurrent] = useState(0);
  const { Scene, id, title } = SCENES[current];
  return (
    <section aria-labelledby="see-it-work" className="site-frame public-section studio-preview">
      <div>
        <h2 id="see-it-work" className="site-heading">Inside the app</h2>
        <div className="preview-options" role="group" aria-label="Choose an example">
          {SCENES.map((scene, index) => (
            <button type="button" key={scene.id} aria-pressed={index === current} aria-controls="scene-preview"
              onClick={() => setCurrent(index)}>
              {scene.title}
              <ChevronRight size={17} aria-hidden />
            </button>
          ))}
        </div>
      </div>
      <figure id="scene-preview" aria-label={title}>
        <Scene key={id} />
        <figcaption className="sr-only" aria-live="polite">{title}</figcaption>
      </figure>
    </section>
  );
}
