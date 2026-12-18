import { prisma } from "@/lib/prisma";
import { pianoExercise } from "@/lib/piano/exercises";

export class PianoAttemptError extends Error {}

export const MAX_SAVES_PER_HOUR = 30;
const MAX_ATTEMPTS = 500;

export interface PianoAttemptInput {
  exerciseId: string;
  mode: string;
  attempts: number;
  correct: number;
  clientKey: string;
}

export interface PianoBest {
  bestAccuracy: number | null;
  runs: number;
}

export const accuracyOf = (a: { attempts: number; correct: number }) => Math.round((a.correct / a.attempts) * 100);

/**
 * Saves one FINISHED run. The browser reports what happened, so the server refuses anything that could not have happened:
 * an unknown exercise, a run that did not reach the last note (correct must equal the exercise length), fewer attempts than notes,
 * or an absurd count. Accuracy is never accepted from the browser; it is worked out here. The same clientKey saves once, so a
 * retry or a double tap cannot add a second run, and a person can save at most MAX_SAVES_PER_HOUR runs an hour.
 */
export async function recordPianoAttempt(userId: string, input: PianoAttemptInput) {
  const exercise = pianoExercise(input.exerciseId);
  if (!exercise) throw new PianoAttemptError("Unknown exercise.");
  if (input.mode !== "guided" && input.mode !== "memory") throw new PianoAttemptError("Unknown mode.");
  const { attempts, correct } = input;
  if (![attempts, correct].every((n) => Number.isInteger(n))) throw new PianoAttemptError("Invalid result.");
  if (correct !== exercise.notes.length) throw new PianoAttemptError("Only a finished run is saved.");
  if (attempts < correct || attempts > MAX_ATTEMPTS) throw new PianoAttemptError("Invalid result.");
  if (typeof input.clientKey !== "string" || input.clientKey.length < 8 || input.clientKey.length > 64) throw new PianoAttemptError("Invalid request.");

  const existing = await prisma.pianoPracticeAttempt.findUnique({ where: { userId_clientKey: { userId, clientKey: input.clientKey } } });
  if (existing) return { saved: false as const, accuracy: accuracyOf(existing) };

  const recent = await prisma.pianoPracticeAttempt.count({ where: { userId, createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
  if (recent >= MAX_SAVES_PER_HOUR) throw new PianoAttemptError("That is a lot of runs. Take a short break and try again later.");

  try {
    await prisma.pianoPracticeAttempt.create({ data: { userId, exerciseId: input.exerciseId, mode: input.mode, attempts, correct, clientKey: input.clientKey } });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2002") return { saved: false as const, accuracy: accuracyOf({ attempts, correct }) };
    throw err;
  }
  return { saved: true as const, accuracy: accuracyOf({ attempts, correct }) };
}

export type PianoBests = Record<"guided" | "memory", PianoBest>;

export async function getPianoBests(userId: string, exerciseId: string): Promise<PianoBests> {
  // Each finished run has a fixed number of correct pitches. Keep that count
  // in the grouping so a study with an older length can still be compared.
  const groups = await prisma.pianoPracticeAttempt.groupBy({
    by: ["mode", "correct"],
    where: { userId, exerciseId },
    _count: { _all: true },
    _min: { attempts: true },
  });
  const results: PianoBests = {
    guided: { runs: 0, bestAccuracy: null },
    memory: { runs: 0, bestAccuracy: null },
  };
  for (const row of groups) {
    if ((row.mode !== "guided" && row.mode !== "memory") || !row._min.attempts) continue;
    const result = results[row.mode];
    result.runs += row._count._all;
    const accuracy = accuracyOf({ attempts: row._min.attempts, correct: row.correct });
    result.bestAccuracy = Math.max(result.bestAccuracy ?? 0, accuracy);
  }
  return results;
}

export async function getPianoBest(userId: string, exerciseId: string): Promise<PianoBest> {
  const { guided, memory } = await getPianoBests(userId, exerciseId);
  const runs = guided.runs + memory.runs;
  return { runs, bestAccuracy: runs ? Math.max(guided.bestAccuracy ?? 0, memory.bestAccuracy ?? 0) : null };
}
