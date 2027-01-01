import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useQuery_experimental, type UseQueryResult } from "convex/react";
import { useMemo } from "react";

// `useQuery_experimental` with `throwOnError: false` reports query
// failures as state instead of throwing during render, so loading,
// not-found (`null`), and error stay distinguishable — plain
// `useQuery` collapses all three into `undefined`/`null`, and the
// old `?? false` / `?? []` / `?? 0` coercions destroyed the loading
// signal entirely (#129).
function dataOrUndefined<Q>(query: UseQueryResult<Q>) {
  return query.status === "success" ? query.data : undefined;
}

export function useProfile({ username }: { username?: Id<"users"> }) {
  const currentUserQuery = useQuery_experimental({
    query: api.users.current,
    args: {},
    throwOnError: false,
  });
  const profileUserQuery = useQuery_experimental({
    query: api.users.byUsername,
    args: username ? { username } : "skip",
    throwOnError: false,
  });

  const currentUser = dataOrUndefined(currentUserQuery);
  const queriedProfileUser = dataOrUndefined(profileUserQuery);
  // `username` mode: the resolved user, `null` once the lookup
  // succeeds with no match, `undefined` while pending/errored.
  // Own profile: mirrors `users.current` (same tri-state).
  const profileUser = username ? queriedProfileUser : currentUser;

  // Dependent queries skip until the profile user is known, so their
  // `pending` status only ever means "waiting on the profile user"
  // or "loading" — never a stale result for a previous user.
  const workoutsQuery = useQuery_experimental({
    query: api.workouts.get,
    args: profileUser ? { userId: profileUser._id } : "skip",
    throwOnError: false,
  });
  const isFolloweeQuery = useQuery_experimental({
    query: api.users.isFollowee,
    args: profileUser ? { userId: profileUser._id } : "skip",
    throwOnError: false,
  });
  const isFollowerQuery = useQuery_experimental({
    query: api.users.isFollower,
    args: profileUser ? { userId: profileUser._id } : "skip",
    throwOnError: false,
  });
  const followersQuery = useQuery_experimental({
    query: api.users.followers,
    args: profileUser ? { userId: profileUser._id } : "skip",
    throwOnError: false,
  });
  const followeesQuery = useQuery_experimental({
    query: api.users.followees,
    args: profileUser ? { userId: profileUser._id } : "skip",
    throwOnError: false,
  });

  const workouts = dataOrUndefined(workoutsQuery);
  const isFollowee = dataOrUndefined(isFolloweeQuery);
  const isFollower = dataOrUndefined(isFollowerQuery);
  const followers = dataOrUndefined(followersQuery)?.list;
  const followees = dataOrUndefined(followeesQuery)?.list;

  // Tri-state ownership: `undefined` while either user is unresolved,
  // so `isVisitor` never reads `true` just because `users.current`
  // has not landed yet. A resolved `null` profile user is a definite
  // non-owner.
  const bothResolved =
    currentUserQuery.status === "success" &&
    (!username || profileUserQuery.status === "success");
  const isOwner = bothResolved
    ? profileUser && currentUser
      ? currentUser._id === profileUser._id
      : false
    : undefined;
  const isVisitor = isOwner === undefined ? undefined : !isOwner;

  // Error only counts for queries that are actually active:
  // dependent queries stay `pending` (skipped) while the profile
  // user is unresolved or `null`, which is not itself an error.
  const isError =
    currentUserQuery.status === "error" ||
    (username && profileUserQuery.status === "error") ||
    (profileUser !== undefined &&
      (workoutsQuery.status === "error" ||
        isFolloweeQuery.status === "error" ||
        isFollowerQuery.status === "error" ||
        followersQuery.status === "error" ||
        followeesQuery.status === "error"));

  const context = useMemo(
    () => ({
      currentUser,
      profileUser,
      isOwner,
      isVisitor,
      isFollowee,
      isFollower,
      workouts,
      followers,
      followees,
      // Header counts come from the server-side totals (exact above the
      // 50-entry drawer cap), not from the capped lists. `undefined`
      // while loading instead of a `0` flash.
      numFollowers: dataOrUndefined(followersQuery)?.total,
      numFollowees: dataOrUndefined(followeesQuery)?.total,
      // Per-query error flag for `workouts.get`, so ProfileWorkouts can
      // show an error state instead of spinning forever on `undefined`
      // when the query fails (the aggregate `isError` also covers
      // unrelated follow/list queries).
      workoutsError: workoutsQuery.status === "error",
      isError,
      // Discriminator for the `null` case: in `username` mode a resolved
      // `null` is a genuine not-found; in own-profile mode `profileUser`
      // mirrors `users.current`, which returns `null` transiently before
      // the user row syncs, so `null` there means "still loading".
      isUsernameLookup: Boolean(username),
    }),
    [
      currentUser,
      profileUser,
      isOwner,
      isVisitor,
      isFollowee,
      isFollower,
      workouts,
      followers,
      followees,
      workoutsQuery,
      followersQuery,
      followeesQuery,
      isError,
      username,
    ],
  );

  return context;
}

export type UseProfileReturn = ReturnType<typeof useProfile>;
