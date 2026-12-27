import { api } from "@/convex/_generated/api";
import { ExerciseFieldsType, SetDataType } from "@/convex/schema";

export default function countSets(
  exercises?: {
    exercise: ExerciseFieldsType;
    sets: SetDataType[];
  }[],
  onlyCompleted = false,
): number {
  let numSets = 0;

  if (!exercises) return numSets;

  for (const { sets } of exercises) {
    for (const set of sets) {
      if (set.done || !onlyCompleted) {
        numSets++;
      }
    }
  }

  return numSets;
}

type SetDataPatch = (typeof api.activeWorkouts.updateSet._args)["setData"];
export function updateSetData(
  sets: SetDataType[],
  setIndex: number,
  setDataPatch: SetDataPatch,
) {
  if (!Number.isInteger(setIndex) || setIndex < 0 || setIndex >= sets.length) {
    throw new Error(`setIndex ${setIndex} out of range`);
  }

  const setData = { ...setDataPatch };

  // A defined-but-non-finite value means "no change": drop it from the
  // patch so the stored value is preserved instead of overwritten with
  // undefined.
  if (setData.weight !== undefined && !Number.isFinite(setData.weight))
    delete setData.weight;
  if (setData.reps !== undefined && !Number.isFinite(setData.reps))
    delete setData.reps;

  sets[setIndex] = {
    ...sets[setIndex],
    ...setData,
  };
  if (setData.done === true && sets[setIndex].weight === undefined) {
    sets[setIndex].weight = sets[setIndex - 1]?.weight ?? 0;
  }
  if (setData.done === true && sets[setIndex].reps === undefined) {
    sets[setIndex].reps = sets[setIndex - 1]?.reps ?? 0;
  }
}
