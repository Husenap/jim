import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import countSets, { updateSetData } from "@/utils/workout/sets";
import calculateVolume from "@/utils/workout/volume";
import {
  useConvexAuth,
  useMutation,
  useQuery,
  useQuery_experimental,
} from "convex/react";
import { useEffect, useMemo, useState } from "react";

export function useActiveWorkout({
  workoutId,
}: {
  workoutId: Id<"activeWorkouts">;
}) {
  const user = useQuery(api.users.current);
  const { isLoading: isAuthLoading, isAuthenticated } = useConvexAuth();
  // `get`/`exercises` throw for callers who are neither the owner nor a
  // follower (#110). `useQuery` would re-throw during render and crash
  // the page; use the experimental variant so the error surfaces as a
  // state `live.tsx` can render instead.
  const workoutQuery = useQuery_experimental({
    query: api.activeWorkouts.get,
    args: { id: workoutId },
    throwOnError: false,
  });
  const exercisesQuery = useQuery_experimental({
    query: api.activeWorkouts.exercises,
    args: { id: workoutId },
    throwOnError: false,
  });
  const activeWorkout =
    workoutQuery.status === "success" ? workoutQuery.data : undefined;
  const exercises =
    exercisesQuery.status === "success" ? exercisesQuery.data : undefined;
  // Suppressed until the viewer is known: both queries throw (no
  // current user) while the Clerk token is loading, and still throw
  // in the first-query race where the token is valid but the `users`
  // row has not synced yet (`users.current` returns `null`). Either
  // would flash the access-denied view at authorized viewers. The
  // suppression is time-boxed so a row that never lands surfaces the
  // error instead of spinning forever.
  // `null` when there is no error; otherwise the query's error message.
  const [expiredWorkoutId, setExpiredWorkoutId] =
    useState<Id<"activeWorkouts"> | null>(null);
  // The provider is not remounted when navigating between live workouts,
  // so reset the expiry when workoutId changes (render-phase adjustment,
  // so the window re-arms even when revisiting a workout: A -> B -> A).
  const [prevWorkoutId, setPrevWorkoutId] = useState(workoutId);
  if (prevWorkoutId !== workoutId) {
    setPrevWorkoutId(workoutId);
    setExpiredWorkoutId(null);
  }
  useEffect(() => {
    const id = setTimeout(() => setExpiredWorkoutId(workoutId), 10_000);
    return () => clearTimeout(id);
  }, [workoutId]);
  const viewerUnknown =
    expiredWorkoutId !== workoutId &&
    (isAuthLoading || user === undefined || (isAuthenticated && user === null));
  const loadError = viewerUnknown
    ? null
    : workoutQuery.status === "error"
      ? workoutQuery.error.message
      : exercisesQuery.status === "error"
        ? exercisesQuery.error.message
        : null;

  const updateNote = useMutation(api.activeWorkouts.updateNote);
  const updateSuperset = useMutation(api.activeWorkouts.updateSuperset);
  const updateSet = useMutation(
    api.activeWorkouts.updateSet,
  ).withOptimisticUpdate(
    (localStore, { id, exerciseIndex, setIndex, setData }) => {
      const exercises = localStore.getQuery(api.activeWorkouts.exercises, {
        id,
      });
      // A stale optimistic cache may no longer hold these indices; the
      // mutation re-validates server-side, so skip rather than throw.
      if (
        exercises &&
        Number.isInteger(exerciseIndex) &&
        exerciseIndex >= 0 &&
        exerciseIndex < exercises.length &&
        Number.isInteger(setIndex) &&
        setIndex >= 0 &&
        setIndex < (exercises[exerciseIndex]?.sets.length ?? 0)
      ) {
        updateSetData(exercises[exerciseIndex].sets, setIndex, setData);

        localStore.setQuery(api.activeWorkouts.exercises, { id }, exercises);
      }
    },
  );
  const addSet = useMutation(api.activeWorkouts.addSet).withOptimisticUpdate(
    (localStore, { id, exerciseIndex }) => {
      const exercises = localStore.getQuery(api.activeWorkouts.exercises, {
        id,
      });
      // Stale optimistic cache: skip rather than throw on bad indices.
      if (
        exercises &&
        Number.isInteger(exerciseIndex) &&
        exerciseIndex >= 0 &&
        exerciseIndex < exercises.length
      ) {
        exercises[exerciseIndex]!.sets.push({
          type: "normal",
          done: false,
        });
        localStore.setQuery(api.activeWorkouts.exercises, { id }, exercises);
      }
    },
  );
  const removeSet = useMutation(
    api.activeWorkouts.removeSet,
  ).withOptimisticUpdate((localStore, { id, exerciseIndex, setIndex }) => {
    const exercises = localStore.getQuery(api.activeWorkouts.exercises, { id });
    if (
      exercises &&
      Number.isInteger(exerciseIndex) &&
      exerciseIndex >= 0 &&
      exerciseIndex < exercises.length &&
      Number.isInteger(setIndex) &&
      setIndex >= 0 &&
      setIndex < (exercises[exerciseIndex]?.sets.length ?? 0)
    ) {
      exercises[exerciseIndex]!.sets.splice(setIndex, 1);
      localStore.setQuery(api.activeWorkouts.exercises, { id }, exercises);
    }
  });
  const addExercise = useMutation(api.activeWorkouts.addExercise);
  const replaceExercise = useMutation(api.activeWorkouts.replaceExercise);
  const removeExercise = useMutation(
    api.activeWorkouts.removeExercise,
  ).withOptimisticUpdate((localStore, { workoutId, exerciseIndex }) => {
    const exercises = localStore.getQuery(api.activeWorkouts.exercises, {
      id: workoutId,
    });
    if (
      exercises &&
      Number.isInteger(exerciseIndex) &&
      exerciseIndex >= 0 &&
      exerciseIndex < exercises.length
    ) {
      exercises.splice(exerciseIndex, 1);
      localStore.setQuery(
        api.activeWorkouts.exercises,
        { id: workoutId },
        exercises,
      );
    }
  });
  const setBodyweight = useMutation(
    api.activeWorkouts.setBodyweight,
  ).withOptimisticUpdate((localStore, { workoutId, bodyweight }) => {
    const activeWorkout = localStore.getQuery(api.activeWorkouts.get, {
      id: workoutId,
    });
    if (activeWorkout) {
      activeWorkout.bodyweight = bodyweight;
      localStore.setQuery(
        api.activeWorkouts.get,
        { id: workoutId },
        activeWorkout,
      );
    }
  });

  const isOwner = !!(
    user &&
    activeWorkout &&
    user._id === activeWorkout.userId
  );

  const volume = calculateVolume(exercises, activeWorkout?.bodyweight);
  const finishedSets = countSets(exercises, true);
  const totalSets = countSets(exercises);

  const context = useMemo(
    () => ({
      activeWorkout,
      loadError,
      user,
      isOwner,
      isSpectate: !isOwner,
      exercises,
      updateNote,
      updateSuperset,
      updateSet,
      addSet,
      removeSet,
      addExercise,
      replaceExercise,
      removeExercise,
      setBodyweight,
      volume,
      finishedSets,
      totalSets,
    }),
    [
      activeWorkout,
      loadError,
      user,
      exercises,
      updateNote,
      updateSuperset,
      updateSet,
      addSet,
      removeSet,
      addExercise,
      replaceExercise,
      removeExercise,
      setBodyweight,
      isOwner,
      volume,
      finishedSets,
      totalSets,
    ],
  );

  return context;
}

export type UseActiveWorkoutReturn = ReturnType<typeof useActiveWorkout>;
