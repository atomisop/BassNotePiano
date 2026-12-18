import { BASS_EXERCISES, GUITAR_EXERCISES, PIANO_EXERCISES } from "./fingerExercises";
import { ROOT_KEYS, type RootKey } from "./music-theory";
import { pianoExercise, EXERCISES } from "./piano/exercises";

export type Instrument = "PIANO" | "BASS" | "GUITAR";
export const instrumentLabels = { PIANO: "Piano", BASS: "Bass", GUITAR: "Guitar" } as const;
export const fingerExercises = { PIANO: PIANO_EXERCISES, BASS: BASS_EXERCISES, GUITAR: GUITAR_EXERCISES };
export const ASSIGNMENT_TEXT_LIMIT = 800;
export const assignmentInbox = "/admin/lessons?section=assignments";
export const studentInbox = "/practice/assignments";

export type PracticeChoice = {
  id: string;
  instrument: Instrument;
  scored: boolean;
  title: string;
  exerciseId: string;
  duetRoot?: RootKey;
};

const guide = (Object.keys(fingerExercises) as Instrument[]).flatMap((instrument) =>
  fingerExercises[instrument].map((exercise) => ({
    id: "finger:" + exercise.id, instrument, scored: false, exerciseId: exercise.id, title: exercise.title,
  })),
);
const piano = Object.values(EXERCISES).map((exercise) => ({
  id: "piano:" + exercise.id,
  instrument: "PIANO" as const,
  scored: true,
  exerciseId: exercise.id,
  title: exercise.title + " in " + exercise.root,
}));
export function duetId(instrument: Instrument, key: RootKey) {
  return "duet:" + instrument + ":" + key;
}
const duets = (Object.keys(instrumentLabels) as Instrument[]).flatMap((instrument) =>
  ROOT_KEYS.map((duetRoot) => ({
    id: duetId(instrument, duetRoot), instrument, duetRoot, scored: false,
    title: "Tizita duet in " + duetRoot, exerciseId: "first-phrase",
  })),
);
export const practiceChoices: PracticeChoice[] = [...guide, ...piano, ...duets];
const byId = new Map(practiceChoices.map((item) => [item.id, item]));

export function practiceChoice(id: string) {
  return byId.get(id) ?? null;
}

export function practiceLink(item: { id: string; exerciseId: string }): string {
  const choice = practiceChoice(item.exerciseId);
  if (!choice) return studentInbox;
  const params = new URLSearchParams({ assignment: item.id });
  if (choice.scored && pianoExercise(choice.exerciseId)) {
    params.set("study", choice.exerciseId);
    return "/practice/piano?" + params.toString();
  }
  return "/practice?" + params.toString();
}
