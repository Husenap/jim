import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { WorkoutDetailsType } from "@/convex/workouts";
import { useOverlayState } from "@heroui/react";
import { useMutation, useQuery, useQuery_experimental } from "convex/react";
import { useCallback, useMemo } from "react";

export function usePost({
  workoutId,
  workoutDetails: initialWorkoutDetails,
}: {
  workoutId?: Id<"workouts">;
  workoutDetails?: WorkoutDetailsType;
}) {
  const currentUser = useQuery(api.users.current);
  const commentsDisclosure = useOverlayState();

  // Fetch workout details if workoutId is provided. The experimental
  // variant with `throwOnError: false` returns an `error` status
  // instead of throwing during render — plain `useQuery` crashes the
  // page on a query error — so `post-details.tsx` can render a
  // failure state instead of crashing.
  const detailsQuery = useQuery_experimental({
    query: api.workouts.details,
    args: workoutId ? { workoutId } : "skip",
    throwOnError: false,
  });
  const queriedWorkoutDetails =
    detailsQuery.status === "success" ? detailsQuery.data : undefined;

  // Use either fetched details or provided details
  const workoutData = workoutId ? queriedWorkoutDetails : initialWorkoutDetails;

  // Setup like mutation with appropriate optimistic update
  const toggleLikeMutation = useMutation(
    api.workouts.toggleLike,
  ).withOptimisticUpdate((localStore, { workoutId }) => {
    if (!currentUser) return;

    // Pure: never mutate the cached `likers` array in place (see
    // updateSet in use-active-workout.ts).
    const toggleLikers = (likers: (typeof currentUser)[]) => {
      const filtered = likers.filter((l) => l._id !== currentUser._id);
      return filtered.length === likers.length
        ? [...filtered, currentUser]
        : filtered;
    };

    // Details cache (detail view). Skip when pending (undefined) or
    // missing (null), or when the cached workout is a different one.
    const details = localStore.getQuery(api.workouts.details, { workoutId });
    if (details?.workout._id === workoutId) {
      localStore.setQuery(
        api.workouts.details,
        { workoutId },
        {
          ...details,
          workout: {
            ...details.workout,
            likers: toggleLikers(details.workout.likers),
          },
        },
      );
    }

    // Paginated feed caches, independently of the details leg above.
    for (const query of localStore.getAllQueries(
      api.workouts.paginatedWorkouts,
    )) {
      if (query.value?.page.some((r) => r.workout._id === workoutId)) {
        localStore.setQuery(api.workouts.paginatedWorkouts, query.args, {
          ...query.value,
          page: query.value.page.map((r) =>
            r.workout._id === workoutId
              ? {
                  ...r,
                  workout: {
                    ...r.workout,
                    likers: toggleLikers(r.workout.likers),
                  },
                }
              : r,
          ),
        });
      }
    }
  });

  // Setup comment mutation
  const addCommentMutation = useMutation(api.comments.addComment);

  // Handler functions
  const toggleLike = useCallback(() => {
    if (workoutData?.workout) {
      toggleLikeMutation({ workoutId: workoutData.workout._id });
    }
  }, [toggleLikeMutation, workoutData]);

  const addComment = useCallback(
    (text: string) => {
      if (workoutData?.workout) {
        addCommentMutation({
          text,
          workoutId: workoutData.workout._id,
        });
      }
    },
    [addCommentMutation, workoutData],
  );

  // `pending` means loading, `success` with `null` means the query
  // resolved with no workout (e.g. a missing owner row), and `error`
  // means the lookup failed. Surface all three so consumers don't
  // spin forever on `null` or on an errored query.
  const isPending =
    workoutId !== undefined && detailsQuery.status === "pending";
  const loadError = workoutId !== undefined && detailsQuery.status === "error";

  // Create context object
  const context = useMemo(
    () => ({
      workout: workoutData?.workout,
      user: workoutData?.user,
      isPending,
      loadError,
      toggleLike: workoutData ? toggleLike : undefined,
      addComment: workoutData ? addComment : undefined,
      currentUser,
      commentsDisclosure,
    }),
    [
      workoutData,
      isPending,
      loadError,
      toggleLike,
      addComment,
      currentUser,
      commentsDisclosure,
    ],
  );

  return context;
}

export type UsePostReturn = ReturnType<typeof usePost>;
