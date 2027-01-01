"use client";

import FullscreenSpinner from "@/components/fullscreen-spinner";
import { usePostContext } from "@/components/post/post-context";
import WorkoutButtons from "@/components/workout/workout-buttons";
import WorkoutCommentsDrawer from "@/components/workout/workout-comments-drawer";
import WorkoutCommentsPreview from "@/components/workout/workout-comments-preview";
import WorkoutExerciseDetails from "@/components/workout/workout-exercise-details";
import WorkoutLikesAndComments from "@/components/workout/workout-likes-and-comments";
import WorkoutMuscleSplit from "@/components/workout/workout-muscle-split";
import WorkoutStats from "@/components/workout/workout-stats";
import WorkoutTitleDescription from "@/components/workout/workout-title-description";
import WorkoutUser from "@/components/workout/workout-user";
import { Separator } from "@heroui/react";
import Link from "next/link";

export default function PostDetails() {
  const { workout, user, isPending, loadError } = usePostContext();
  const hasFailed = !isPending && (loadError || !workout || !user);

  if (!isPending && !hasFailed) {
    return (
      <>
        <div className="flex w-full flex-row">
          <WorkoutUser />
        </div>
        <WorkoutTitleDescription />
        <WorkoutStats />
        <WorkoutLikesAndComments />
        <div className="-mx-2">
          <Separator />
        </div>
        <WorkoutButtons />
        <WorkoutCommentsPreview />
        <div className="-mx-2">
          <Separator />
        </div>
        <WorkoutMuscleSplit />
        <div>
          <WorkoutExerciseDetails />
        </div>
        <WorkoutCommentsDrawer />
      </>
    );
  }

  // Persistent polite live region: it stays mounted while loading so
  // the failure message is announced when it replaces the spinner,
  // instead of being inserted unseen.
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="flex w-full flex-1 flex-col items-start gap-2"
    >
      {isPending ? (
        <FullscreenSpinner />
      ) : (
        <>
          <p>Failed to get workout details. Please try again.</p>
          <Link
            href="/home"
            className="focus-visible:outline-foreground underline hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Back to feed
          </Link>
        </>
      )}
    </div>
  );
}
