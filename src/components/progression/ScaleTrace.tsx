import { spellScale } from "@/lib/music-theory";

const position: Record<string, number> = { C: 68, D: 63, E: 58, F: 53, G: 48, A: 43, B: 38 };

// The degree spelling matters here. F sharp sits on a different line from G flat.
export function ScaleTrace({ formula }: { formula: string }) {
  let notes: string[];
  try {
    notes = spellScale("C", formula).notes;
  } catch {
    // A custom roadmap can contain prose instead of a degree formula.
    return null;
  }
  if (notes.length < 2 || notes.length > 12 || notes.some((note) => !/^[A-G][#b]?$/.test(note))) return null;
  const width = notes.length > 9 ? 300 : 228;
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${width} 84`} fill="none" stroke="currentColor" className="scale-trace">
      {[18, 28, 38, 48, 58].map((y) => <path key={y} d={`M0 ${y} H${width}`} opacity=".35" />)}
      <g strokeLinecap="round">
        <path d="M24 56 C12 51 20 36 30 43 C40 51 29 65 17 59 C7 54 8 43 16 35 C23 28 34 18 26 5 C19 12 19 20 21 29 L29 68 C31 80 17 81 17 73" strokeWidth="2" />
        <path d="M12 49 Q8 40 19 30 Q28 22 28 13 Q33 21 19 35 Q13 41 12 49 M17 49 C20 37 35 40 34 51 C30 43 21 42 17 49" fill="currentColor" />
        <circle cx="19" cy="72" r="3" fill="currentColor" />
      </g>
      {[...notes, "C"].map((note, i) => {
        const x = 49 + i * ((width - 61) / notes.length);
        const y = i === notes.length ? 33 : position[note[0]];
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            {y === 68 && <path d="M-8 0 H8" />}
            {note[1] === "b" && <path d="M-11 -10 V4 Q-3 -3 -8 -3 Q-10 -3 -11 0" strokeWidth="1.45" />}
            {note[1] === "#" && <path d="M-12 -6 V7 M-8 -7 V6 M-14 -2 L-6 -4 M-14 3 L-6 1" strokeWidth="1.35" />}
            <ellipse rx="5.8" ry="4.15" transform="rotate(-22)" fill="currentColor" />
            <path d={y > 38 ? "M5.1 -1 V-30" : "M-5.1 1 V30"} strokeWidth="1.55" />
          </g>
        );
      })}
    </svg>
  );
}
