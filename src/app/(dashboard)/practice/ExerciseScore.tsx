import type { GuitarExercise, GuitarStep, PianoExercise } from "@/lib/fingerExercises";

const KEYS = ["C", "D", "E", "F", "G", "A", "B", "C"];

// The exercises begin on C. A C reached from the upper half of the
// octave is the high C, including the top of the broken chord.
function keyPositions(notes: string[]) {
  let previous = 0;
  return notes.map((note) => {
    const key = note === "C" && previous >= 4 ? 7 : KEYS.indexOf(note);
    previous = key;
    return key;
  });
}

type ScoreProps<T> = { exercise: T; activeStep: number | null };

export function PianoScore({ exercise, activeStep }: ScoreProps<PianoExercise>) {
  const [right, left] = exercise.sections;
  const positions = keyPositions(right.steps.map((step) => step.note));
  const lit = activeStep === null ? null : positions[activeStep];
  const beats = right.steps.map((step, index) => ({ index, note: step.note, right: step.finger, left: left.steps[index].finger }));
  const rows = beats.length > 11 ? [beats.slice(0, 8), beats.slice(8)] : [beats];

  return (
    <section className="exercise-score piano-score" aria-label="Piano fingering">
      <div className="score-sequences">
        {rows.map((row, i) => (
          <div className="score-sequence" key={i}>
            <div className="score-labels" aria-hidden><span>Note</span><span>Right</span><span>Left</span></div>
            <ol aria-label={rows.length === 1 ? "Notes and fingers" : `Notes and fingers, part ${i + 1}`} className="score-steps">
              {row.map((beat) => (
                <li key={beat.index} aria-current={beat.index === activeStep ? "step" : undefined}>
                  <span className="sr-only">{beat.note}, right finger {beat.right}, left finger {beat.left}</span>
                  <b aria-hidden>{beat.note}</b>
                  <span aria-hidden>{beat.right}</span>
                  <span aria-hidden>{beat.left}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <div aria-hidden className="score-keys">
        {KEYS.map((note, key) => (
          <div key={key} data-lit={key === lit} data-used={positions.includes(key)}>
            {note}
            {[0, 1, 3, 4, 5].includes(key) && <i />}
          </div>
        ))}
      </div>
      <p className="score-key">1 is your thumb. 5 is your little finger.</p>
    </section>
  );
}

const plucking = { T: "thumb", I: "index", M: "middle", R: "ring" };

function stepLabel(step: GuitarStep, names: string[]) {
  const stroke = step.pickFinger ? plucking[step.pickFinger] : step.pick === "D" ? "down" : "up";
  const note = step.finger ? `fret ${step.fret}, finger ${step.finger}` : "open";
  return `String ${step.string}, ${names[step.string - 1]}, ${note}, ${stroke}`;
}

export function StringScore({ exercise, activeStep }: ScoreProps<GuitarExercise>) {
  const bass = exercise.strings === 4;
  const names = bass ? ["G", "D", "A", "E"] : ["e", "B", "G", "D", "A", "E"];
  const fingerstyle = exercise.steps.some((step) => step.pickFinger);
  const fretted = exercise.steps.some((step) => step.finger);
  const fingers = Array.from(new Set(exercise.steps.map((step) => step.pickFinger)));
  const legend = fingers.map((finger) => finger ? `${finger} = ${plucking[finger]}` : "").join(" · ");
  return (
    <section className="exercise-score string-score" aria-label={bass ? "Bass tab" : "Guitar tab"}>
      <div className="tab-score">
        <div className="string-labels" aria-hidden>
          <span>{fingerstyle ? "Pluck" : "Pick"}</span>
          {names.map((name) => <b key={name}>{name}</b>)}
          {fretted && <span>Finger</span>}
        </div>
        <ol className="tab-steps" aria-label="Strings and frets">
          {exercise.steps.map((step, index) => (
            <li key={index} aria-current={index === activeStep ? "step" : undefined}>
              <span className="sr-only">{stepLabel(step, names)}</span>
              <span aria-hidden>{step.pick === "D" ? "↓" : step.pick === "U" ? "↑" : step.pickFinger}</span>
              {names.map((name, i) => (
                <span className="tab-string" key={name} aria-hidden>
                  {step.string === i + 1 && <b>{step.fret}</b>}
                </span>
              ))}
              {fretted && <span aria-hidden>{step.finger}</span>}
            </li>
          ))}
        </ol>
      </div>
      <p className="score-key">{fingerstyle ? legend : "↓ Downstroke · ↑ Upstroke"}</p>
      <p className="score-key">{fretted ? "Numbers on the strings are frets. Finger 1 is your index." : "0 means an open string."}</p>
    </section>
  );
}
