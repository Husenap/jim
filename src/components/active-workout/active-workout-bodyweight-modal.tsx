import BodyweightModal from "@/components/bodyweight/bodyweight-modal";
import { useActiveWorkoutContext } from "@/components/active-workout/active-workout-context";
import type { UseOverlayStateReturn } from "@heroui/react";

export default function ActiveWorkoutBodyweightModal({
  disclosure,
}: {
  disclosure: UseOverlayStateReturn;
}) {
  const { activeWorkout, setBodyweight } = useActiveWorkoutContext();

  return (
    <BodyweightModal
      disclosure={disclosure}
      onSubmit={(bodyweight) => {
        if (!activeWorkout) return;
        return setBodyweight({
          workoutId: activeWorkout._id,
          bodyweight,
        });
      }}
    />
  );
}
