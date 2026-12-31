import { api } from "@/convex/_generated/api";
import { ExerciseFieldsType, SetDataType } from "@/convex/schema";

// `onlyCompleted` defaults to false: by default every set counts,
// including not-done ones (only `calculateVolume` filters to done sets).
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

  // A `null` value explicitly clears the stored field: delete it from the
  // merged set below. An omitted (`undefined`) value leaves the stored
  // field unchanged.
  const cleared = new Set<keyof SetDataPatch>();
  if (setData.weight === null) cleared.add("weight");
  if (setData.reps === null) cleared.add("reps");

  // Build the patch from finite numbers only: a defined-but-non-finite
  // value means "no change", so it is dropped and the stored value is
  // preserved instead of overwritten.
  const patch: Partial<SetDataType> = {};
  if (setData.type !== undefined) patch.type = setData.type;
  if (setData.done !== undefined) patch.done = setData.done;
  if (typeof setData.weight === "number" && Number.isFinite(setData.weight)) {
    patch.weight = setData.weight;
  }
  if (typeof setData.reps === "number" && Number.isFinite(setData.reps)) {
    patch.reps = setData.reps;
  }

  sets[setIndex] = {
    ...sets[setIndex],
    ...patch,
  };
  if (cleared.has("weight")) delete sets[setIndex].weight;
  if (cleared.has("reps")) delete sets[setIndex].reps;
  // An explicit clear wins over the done backfill for the cleared field.
  if (
    setData.done === true &&
    !cleared.has("weight") &&
    sets[setIndex].weight === undefined
  ) {
    sets[setIndex].weight = sets[setIndex - 1]?.weight ?? 0;
  }
  if (
    setData.done === true &&
    !cleared.has("reps") &&
    sets[setIndex].reps === undefined
  ) {
    sets[setIndex].reps = sets[setIndex - 1]?.reps ?? 0;
  }
}
