import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import {
  expireViewerWindow,
  initialViewerWindow,
  isViewerUnknown,
  viewerWindowFor,
  type ViewerWindowState,
} from "@/utils/viewer-window";
import {
  isExerciseIndexInRange,
  isSetIndexInRange,
} from "@/utils/workout/optimistic-guards";
import countSets, { updateSetData } from "@/utils/workout/sets";
import { cleanupSupersetAfterRemoval } from "@/utils/workout/superset";
import calculateVolume from "@/utils/workout/volume";
import {
  useConvexAuth,
  useMutation,
  useQuery_experimental,
} from "convex/react";
import { useEffect, useMemo, useState } from "react";

export function useActiveWorkout({
  workoutId,
}: {
  workoutId: Id<"activeWorkouts">;
}) {
  const userQuery = useQuery_experimental({
    query: api.users.current,
    args: {},
    throwOnError: false,
  });
  const user = userQuery.status === "success" ? userQuery.data : undefined;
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
  // The provider is not remounted when navigating between live workouts,
  // so the window re-arms on every workoutId change (render-phase
  // adjustment, so revisits A -> B -> A re-arm too) via
  // `viewerWindowFor`; the timer records the expiry.
  const [viewerWindow, setViewerWindow] = useState<
    ViewerWindowState<Id<"activeWorkouts">>
  >(() => initialViewerWindow(workoutId));
  const reArmed = viewerWindowFor(viewerWindow, workoutId);
  if (reArmed !== viewerWindow) setViewerWindow(reArmed);
  useEffect(() => {
    const id = setTimeout(
      () => setViewerWindow((prev) => expireViewerWindow(prev, workoutId)),
      10_000,
    );
    return () => clearTimeout(id);
  }, [workoutId]);
  const viewerUnknown = isViewerUnknown(viewerWindow, workoutId, {
    isAuthLoading,
    user,
    isAuthenticated,
  });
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
      if (exercises && isSetIndexInRange(exercises, exerciseIndex, setIndex)) {
        // Never mutate the cached result in place: `getQuery` returns
        // the client's stored object, and Convex replays still-pending
        // optimistic updates over it when one completes, so mutating it
        // corrupts the base and drops/duplicates sets. Patch a copy.
        const next = exercises.map((exercise, i) =>
          i === exerciseIndex
            ? { ...exercise, sets: [...exercise.sets] }
            : exercise,
        );
        updateSetData(next[exerciseIndex]!.sets, setIndex, setData);

        localStore.setQuery(api.activeWorkouts.exercises, { id }, next);
      }
    },
  );
  const addSet = useMutation(api.activeWorkouts.addSet).withOptimisticUpdate(
    (localStore, { id, exerciseIndex }) => {
      const exercises = localStore.getQuery(api.activeWorkouts.exercises, {
        id,
      });
      // Stale optimistic cache: skip rather than throw on bad indices.
      if (exercises && isExerciseIndexInRange(exercises, exerciseIndex)) {
        // Copy before mutating — see updateSet above.
        const next = exercises.map((exercise, i) =>
          i === exerciseIndex
            ? {
                ...exercise,
                sets: [
                  ...exercise.sets,
                  { type: "normal" as const, done: false },
                ],
              }
            : exercise,
        );
        localStore.setQuery(api.activeWorkouts.exercises, { id }, next);
      } else if (process.env.NODE_ENV === "development") {
        console.warn(
          "addSet optimistic update skipped: stale cache for workout",
          id,
        );
      }
    },
  );
  const removeSet = useMutation(
    api.activeWorkouts.removeSet,
  ).withOptimisticUpdate((localStore, { id, exerciseIndex, setIndex }) => {
    const exercises = localStore.getQuery(api.activeWorkouts.exercises, { id });
    if (exercises && isSetIndexInRange(exercises, exerciseIndex, setIndex)) {
      // Copy before mutating — see updateSet above.
      const next = exercises.map((exercise, i) =>
        i === exerciseIndex
          ? {
              ...exercise,
              sets: exercise.sets.filter((_, setIdx) => setIdx !== setIndex),
            }
          : exercise,
      );
      localStore.setQuery(api.activeWorkouts.exercises, { id }, next);
    } else if (process.env.NODE_ENV === "development") {
      console.warn(
        "removeSet optimistic update skipped: stale cache for workout",
        id,
      );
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
    if (exercises && isExerciseIndexInRange(exercises, exerciseIndex)) {
      // `cleanupSupersetAfterRemoval` is pure (returns a new array);
      // filter rather than splice the cached array first.
      localStore.setQuery(
        api.activeWorkouts.exercises,
        { id: workoutId },
        cleanupSupersetAfterRemoval(
          exercises.filter((_, i) => i !== exerciseIndex),
        ),
      );
    } else if (process.env.NODE_ENV === "development") {
      console.warn(
        "removeExercise optimistic update skipped: stale cache for workout",
        workoutId,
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
      localStore.setQuery(
        api.activeWorkouts.get,
        { id: workoutId },
        {
          ...activeWorkout,
          bodyweight,
        },
      );
    } else if (process.env.NODE_ENV === "development") {
      console.warn(
        "setBodyweight optimistic update skipped: stale cache for workout",
        workoutId,
      );
    }
  });

  // Tri-state ownership (#129): `undefined` while `users.current`
  // or the workout is unresolved, so `isSpectate` never reads `true`
  // just because the current user has not landed yet (which flashed
  // the read-only spectate view at the owner). A resolved `null`
  // workout (finished) is a definite non-owner; a resolved `null`
  // `user` (unsynced row) is also treated as a definite non-owner —
  // a transient spectate flash is possible, but the server gate
  // (`assertCanViewActiveWorkout`) makes a false owner impossible.
  const isOwner =
    userQuery.status === "success" && activeWorkout !== undefined
      ? activeWorkout && user
        ? user._id === activeWorkout.userId
        : false
      : undefined;

  const volume = calculateVolume(exercises, activeWorkout?.bodyweight);
  const finishedSets = countSets(exercises, true);
  const totalSets = countSets(exercises);

  const context = useMemo(
    () => ({
      activeWorkout,
      loadError,
      user,
      isOwner,
      isSpectate: isOwner === undefined ? undefined : !isOwner,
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
