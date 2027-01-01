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

export default function PostDetails() {
  const { workout, user, isPending } = usePostContext();

  if (isPending) {
    return <FullscreenSpinner />;
  }

  if (!workout || !user) {
    return <p role="alert">Failed to get workout details. Please try again.</p>;
  }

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
