/**
 * Bounds guards for `use-active-workout.ts` optimistic updates. A stale
 * optimistic cache may no longer hold the indices the mutation refers
 * to; the mutation re-validates server-side, so callers skip the patch
 * rather than throwing. Pure so the guards are unit-testable without
 * a Convex client.
 */
export type OptimisticExercise = { sets: readonly unknown[] };

export function isExerciseIndexInRange(
  exercises: readonly OptimisticExercise[],
  exerciseIndex: number,
): boolean {
  return (
    Number.isInteger(exerciseIndex) &&
    exerciseIndex >= 0 &&
    exerciseIndex < exercises.length
  );
}

export function isSetIndexInRange(
  exercises: readonly OptimisticExercise[],
  exerciseIndex: number,
  setIndex: number,
): boolean {
  return (
    isExerciseIndexInRange(exercises, exerciseIndex) &&
    Number.isInteger(setIndex) &&
    setIndex >= 0 &&
    setIndex < (exercises[exerciseIndex]?.sets.length ?? 0)
  );
}
