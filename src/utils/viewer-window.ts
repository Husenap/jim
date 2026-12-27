/**
 * Time-boxed suppression window for live-workout load errors.
 *
 * Both `activeWorkouts.get`/`exercises` throw while the viewer is
 * unknown (Clerk token still loading, `users.current` pending, or a
 * valid token whose `users` row has not synced yet). Suppressing the
 * error briefly hides the resulting access-denied flash at authorized
 * viewers, but the window must expire so a row that never lands
 * surfaces the error instead of spinning forever.
 *
 * The provider is not remounted when navigating between live workouts,
 * so the window is keyed by workout id and re-armed on every change —
 * including revisiting a workout (A → B → A). Pure state transitions
 * live here so they are unit-testable; the hook owns the timer.
 */
export type ViewerWindowState<T extends string = string> = {
  /** The workout id the window is currently armed for. */
  prevWorkoutId: T | null;
  /** The workout id whose window has expired, if any. */
  expiredWorkoutId: T | null;
};

export function initialViewerWindow<T extends string>(
  workoutId: T,
): ViewerWindowState<T> {
  return { prevWorkoutId: workoutId, expiredWorkoutId: null };
}

/** Re-arm the window when navigating to a different workout. */
export function viewerWindowFor<T extends string>(
  state: ViewerWindowState<T>,
  workoutId: T,
): ViewerWindowState<T> {
  if (state.prevWorkoutId === workoutId) return state;
  return { prevWorkoutId: workoutId, expiredWorkoutId: null };
}

/** Record that the window for `workoutId` has expired. */
export function expireViewerWindow<T extends string>(
  state: ViewerWindowState<T>,
  workoutId: T,
): ViewerWindowState<T> {
  return { ...state, expiredWorkoutId: workoutId };
}

export function isViewerUnknown<T extends string>(
  state: ViewerWindowState<T>,
  workoutId: T,
  conditions: {
    isAuthLoading: boolean;
    /** The `users.current` result: `undefined` while pending. */
    user: unknown;
    isAuthenticated: boolean;
  },
): boolean {
  return (
    state.expiredWorkoutId !== workoutId &&
    (conditions.isAuthLoading ||
      conditions.user === undefined ||
      (conditions.isAuthenticated && conditions.user === null))
  );
}
