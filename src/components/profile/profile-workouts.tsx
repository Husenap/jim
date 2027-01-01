import FullscreenSpinner from "@/components/fullscreen-spinner";
import { useProfileContext } from "@/components/profile/profile-context";
import { TypographyH2 } from "@/components/typography";
import WorkoutFeed from "@/components/workout/workout-feed";
import { Dumbbell } from "lucide-react";

export default function ProfileWorkouts() {
  const { profileUser, workouts, workoutsError } = useProfileContext();

  return (
    <>
      {workouts === undefined && workoutsError ? (
        // `workouts.get` failed: `undefined` alone would spin forever
        // (#129); distinguish the error from loading.
        <p className="text-center" role="alert">
          Couldn&apos;t load workouts. Please try again.
        </p>
      ) : workouts === undefined ? (
        <FullscreenSpinner />
      ) : workouts === null ? (
        // `null` (explicit-but-missing user) is distinct from an
        // empty list (#129).
        <p className="text-center">User not found.</p>
      ) : (
        <>
          <TypographyH2>Workouts</TypographyH2>
          {workouts.length > 0 ? (
            <div className="-mx-2">
              <WorkoutFeed userId={profileUser?._id} />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-8">
              <Dumbbell size={32} />
              <span className="text-center">No workouts yet.</span>
            </div>
          )}
        </>
      )}
    </>
  );
}
