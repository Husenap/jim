import { useActiveWorkoutContext } from "@/components/active-workout/active-workout-context";
import ActiveWorkoutSupersetDrawer from "@/components/active-workout/active-workout-superset-drawer";
import DrawerMenu from "@/components/drawer-menu/drawer-menu";
import DrawerMenuContent from "@/components/drawer-menu/drawer-menu-content";
import DrawerMenuTrigger from "@/components/drawer-menu/drawer-menu-trigger";
import ExercisesDrawer from "@/components/exercise-list/exercises-drawer";
import { Doc } from "@/convex/_generated/dataModel";
import { isBodyweightExercise } from "@/utils/workout/exercise";
import { Button, MenuItem, useOverlayState } from "@heroui/react";
import { ArrowUpDown, Ellipsis, Plus, Replace, Scale, X } from "lucide-react";

export default function ExerciseMenu({
  exerciseIndex,
  onUpdateBodyweight,
}: {
  exerciseIndex: number;
  onUpdateBodyweight: () => void;
}) {
  const {
    activeWorkout,
    exercises,
    removeExercise,
    replaceExercise,
    updateSuperset,
  } = useActiveWorkoutContext();
  const exercise = exercises![exerciseIndex];

  const supersetDisclosure = useOverlayState();
  const exercisesDrawerDisclosure = useOverlayState();

  const onReplaceExercise = async (e: Doc<"exercises">) => {
    replaceExercise({
      workoutId: activeWorkout!._id,
      exerciseIndex,
      exerciseId: e._id,
    });
  };

  return (
    <>
      <DrawerMenu
        trigger={
          <DrawerMenuTrigger>
            <Button
              isIconOnly
              variant="ghost"
              size="md"
              aria-label="Exercise menu"
            >
              <Ellipsis size={20} />
            </Button>
          </DrawerMenuTrigger>
        }
        content={
          <DrawerMenuContent ariaLabel="Exercise Menu">
            <MenuItem
              key="reorder"
              id="reorder"
              textValue="Reorder Exercises"
              className="under-construction"
            >
              <ArrowUpDown />
              Reorder Exercises
            </MenuItem>
            <MenuItem
              key="replace"
              id="replace"
              textValue="Replace Exercise"
              onAction={exercisesDrawerDisclosure.open}
            >
              <Replace />
              Replace Exercise
            </MenuItem>
            {isBodyweightExercise(exercise.exercise.exerciseType) && (
              <MenuItem
                key="update-bodyweight"
                id="update-bodyweight"
                textValue="Update Bodyweight"
                onAction={onUpdateBodyweight}
              >
                <Scale />
                Update Bodyweight
              </MenuItem>
            )}
            {exercise.superset !== undefined ? (
              <MenuItem
                key="remove-superset"
                id="remove-superset"
                textValue="Remove from Superset"
                onAction={() => {
                  updateSuperset({
                    id: activeWorkout!._id,
                    exerciseIndex,
                    withIndex: undefined,
                  });
                }}
              >
                <X />
                Remove from Superset
              </MenuItem>
            ) : (
              <MenuItem
                key="add-superset"
                id="add-superset"
                textValue="Add to Superset"
                onAction={supersetDisclosure.open}
              >
                <Plus />
                Add to Superset
              </MenuItem>
            )}
            <MenuItem
              key="delete"
              id="delete"
              variant="danger"
              className="text-danger"
              textValue="Remove Exercise"
              onAction={() => {
                removeExercise({
                  workoutId: activeWorkout!._id,
                  exerciseIndex,
                });
              }}
            >
              <X />
              Remove Exercise
            </MenuItem>
          </DrawerMenuContent>
        }
      />

      <ExercisesDrawer
        onSelect={onReplaceExercise}
        disclosure={exercisesDrawerDisclosure}
      />

      <ActiveWorkoutSupersetDrawer
        disclosure={supersetDisclosure}
        exerciseIndex={exerciseIndex}
      />
    </>
  );
}
