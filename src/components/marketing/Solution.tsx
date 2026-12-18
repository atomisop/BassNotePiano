import { SCALE_GROUPS } from "@/lib/curriculum";
import { ChevronDown } from "@/components/ui/appIcons";

const stages = [
  { title: "Foundations", start: 0, end: 6 },
  { title: "Tizita", start: 6, end: 8 },
  { title: "Bati", start: 8, end: 11 },
  { title: "Ambassel", start: 11, end: 13 },
  { title: "Anchihoye", start: 13, end: 15 },
];

export function Solution() {
  return (
    <section id="curriculum" className="outline-preview" aria-labelledby="method-title">
      <h2 id="method-title">Course outline</h2>
      <p>Based on the method book <em>Ethiopian Scales, Rhythm &amp; Chords</em>.</p>
      {stages.map(({ title, start, end }) => (
        <details key={title} name="course-section">
          <summary>
            <span>{title}</span>
            <span>{end - start} scales</span>
            <ChevronDown size={17} aria-hidden />
          </summary>
          <ol start={start + 1}>
            {SCALE_GROUPS.slice(start, end).map((scale) => (
              <li key={scale.slug}>
                <span>{scale.code}</span>
                {scale.kinitName ?? scale.title}
              </li>
            ))}
          </ol>
        </details>
      ))}
    </section>
  );
}
