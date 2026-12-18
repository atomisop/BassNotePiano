import { notFound } from "next/navigation";
import { practiceChoice } from "@/lib/assignmentCatalog";
import { currentAssignment } from "@/lib/assignments";

export async function assignedExercise(studentId: string, id: string | undefined, scored: boolean) {
  if (id === undefined) return null;
  const item = await currentAssignment(studentId, id);
  const choice = item && practiceChoice(item.exerciseId);
  if (!item || !choice || choice.scored !== scored) notFound();
  return {
    id: item.id, exerciseId: choice.exerciseId, instrument: choice.instrument, duetRoot: choice.duetRoot,
    instruction: item.instruction, submitted: !!item.submittedAt,
  };
}
