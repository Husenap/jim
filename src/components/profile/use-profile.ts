import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useQuery } from "convex/react";
import { useMemo } from "react";

export function useProfile({ username }: { username?: Id<"users"> }) {
  const currentUser = useQuery(api.users.current);
  const queriedProfileUser = useQuery(
    api.users.byUsername,
    username ? { username: username } : "skip",
  );
  const profileUser = username ? queriedProfileUser : currentUser;
  const workouts = useQuery(api.workouts.get, { userId: profileUser?._id });

  const isFollowee =
    useQuery(api.users.isFollowee, { userId: profileUser?._id }) ?? false;
  const isFollower =
    useQuery(api.users.isFollower, { userId: profileUser?._id }) ?? false;

  const followersQuery = useQuery(api.users.followers, {
    userId: profileUser?._id,
  });
  const followers = useMemo(() => followersQuery?.list ?? [], [followersQuery]);
  const followeesQuery = useQuery(api.users.followees, {
    userId: profileUser?._id,
  });
  const followees = useMemo(() => followeesQuery?.list ?? [], [followeesQuery]);

  const isOwner = !!(
    currentUser &&
    profileUser &&
    currentUser._id === profileUser._id
  );

  const context = useMemo(
    () => ({
      currentUser,
      profileUser,
      isOwner,
      isVisitor: !isOwner,
      isFollowee,
      isFollower,
      workouts,
      followers,
      followees,
      // Header counts come from the server-side totals (exact above the
      // 50-entry drawer cap), not from the capped lists.
      numFollowers: followersQuery?.total ?? 0,
      numFollowees: followeesQuery?.total ?? 0,
    }),
    [
      currentUser,
      profileUser,
      isOwner,
      isFollowee,
      isFollower,
      workouts,
      followers,
      followees,
      // Read from these queries directly (numFollowers/numFollowees), so
      // they must be deps even though the list memos above also key off
      // them: a total-only change must still bust this memo.
      followersQuery,
      followeesQuery,
    ],
  );

  return context;
}

export type UseProfileReturn = ReturnType<typeof useProfile>;
