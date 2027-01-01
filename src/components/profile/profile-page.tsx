"use client";

import FullscreenSpinner from "@/components/fullscreen-spinner";
import { useProfileContext } from "@/components/profile/profile-context";
import ProfileDashboard from "@/components/profile/profile-dashboard";
import ProfileUserData from "@/components/profile/profile-user-data";
import ProfileWorkouts from "@/components/profile/profile-workouts";
import { TypographyH2 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { Button, Link, toast } from "@heroui/react";
import { useMutation } from "convex/react";
import { useState } from "react";

export default function ProfilePage({
  showDashboard = false,
  showRoutines = false,
}: {
  showDashboard?: boolean;
  showRoutines?: boolean;
}) {
  const {
    profileUser,
    currentUser,
    isVisitor,
    isFollowee,
    isFollower,
    isError,
    isUsernameLookup,
  } = useProfileContext();
  const toggleFollowMutation = useMutation(api.users.toggleFollow);
  const [isTogglingFollow, setIsTogglingFollow] = useState(false);
  const toggleFollow = async () => {
    if (!profileUser || isTogglingFollow) return;
    setIsTogglingFollow(true);
    try {
      await toggleFollowMutation({ userId: profileUser._id });
    } catch {
      toast.danger("Failed to update follow status");
    } finally {
      setIsTogglingFollow(false);
    }
  };

  if (profileUser === undefined) {
    // `undefined` means loading or an errored lookup; don't spin
    // forever on the latter (#129).
    return isError ? (
      <p className="text-center" role="alert">
        Couldn&apos;t load this profile. Please try again.
      </p>
    ) : (
      <FullscreenSpinner />
    );
  }

  if (profileUser === null) {
    // `null` is only a not-found in `username` mode: own-profile mode
    // mirrors `users.current`, which is `null` transiently before the
    // user row syncs (#129), so spin instead of claiming the user
    // does not exist.
    return isUsernameLookup ? (
      <p className="text-center">User not found.</p>
    ) : (
      <FullscreenSpinner />
    );
  }

  return (
    <>
      <ProfileUserData />
      {profileUser?.bio && (
        <p className="my-prose">
          {profileUser.bio.split("\n").map((text, i) => (
            <span key={i}>
              {text}
              <br />
            </span>
          ))}
        </p>
      )}
      {profileUser?.link &&
        !/[\s/@\\]/.test(profileUser.link) &&
        !profileUser.link.includes("://") && (
          <Link
            href={`https://${profileUser.link}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {profileUser.link}
            <Link.Icon />
          </Link>
        )}
      {profileUser && currentUser && isVisitor && (
        <Button
          onPress={() => void toggleFollow()}
          isPending={isTogglingFollow}
          isDisabled={isTogglingFollow}
          className={isFollowee ? "text-foreground w-full" : "w-full"}
          variant={isFollowee ? "secondary" : "primary"}
        >
          {isFollowee ? "Following" : isFollower ? "Follow Back" : "Follow"}
        </Button>
      )}
      {showDashboard && <ProfileDashboard />}
      {showRoutines && (
        <div className="under-construction">
          <TypographyH2>Routines</TypographyH2>
        </div>
      )}
      <ProfileWorkouts />
    </>
  );
}
