"use client";

import ExerciseAvatar from "@/components/exercise-avatar";
import { useExercisesContext } from "@/components/exercise-list/exercises-context";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import { TypographyH2 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { Doc } from "@/convex/_generated/dataModel";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Button } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useCallback, useMemo } from "react";

export default function ExercisesList({
  onSelect,
}: {
  onSelect?: (exercise: Doc<"exercises">) => void;
}) {
  const {
    data: builtinExercises,
    isPending: isPendingBuiltin,
    isSuccess: isSuccessBuiltin,
  } = useQueryWithStatus(api.exercises.builtin);
  const {
    data: customExercises,
    isPending: isPendingCustom,
    isSuccess: isSuccessCustom,
  } = useQueryWithStatus(api.exercises.custom);

  const { search, muscleGroup, equipment } = useExercisesContext();

  const exerciseFilter = useCallback(
    (exercise: Doc<"exercises">) => {
      if (search.length > 0) {
        if (exercise.name.toLowerCase().indexOf(search.toLowerCase()) == -1) {
          return false;
        }
      }
      if (muscleGroup.size > 0) {
        if (
          muscleGroup.intersection(
            new Set(exercise.muscleGroups.map((mg) => mg.muscleGroup)),
          ).size === 0
        ) {
          return false;
        }
      }
      if (equipment.size > 0) {
        if (!equipment.has(exercise.equipment)) {
          return false;
        }
      }
      return true;
    },
    [search, muscleGroup, equipment],
  );

  const filteredBuiltinExercises = useMemo(() => {
    return (builtinExercises ?? []).filter(exerciseFilter);
  }, [builtinExercises, exerciseFilter]);
  const filteredCustomExercises = useMemo(() => {
    return (customExercises ?? []).filter(exerciseFilter);
  }, [customExercises, exerciseFilter]);

  return (
    <>
      {isPendingBuiltin || isPendingCustom ? (
        <FullscreenSpinner />
      ) : (
        <>
          {isSuccessCustom && filteredCustomExercises.length > 0 && (
            <>
              <TypographyH2>Custom exercises</TypographyH2>
              <ExerciseListCategory
                exercises={filteredCustomExercises}
                onSelect={onSelect}
              />
            </>
          )}
          {isSuccessBuiltin && filteredBuiltinExercises.length > 0 && (
            <>
              <TypographyH2>Built-in exercises</TypographyH2>
              <ExerciseListCategory
                exercises={filteredBuiltinExercises}
                onSelect={onSelect}
              />
            </>
          )}
          {isSuccessBuiltin &&
            isSuccessCustom &&
            filteredBuiltinExercises.length === 0 &&
            filteredCustomExercises.length === 0 && (
              <p className="text-foreground/60 text-sm">
                No exercises match your filters.
              </p>
            )}
        </>
      )}
    </>
  );
}

function ExerciseListCategory({
  exercises,
  onSelect,
}: {
  exercises: Doc<"exercises">[] | undefined;
  onSelect?: (exercise: Doc<"exercises">) => void;
}) {
  return (
    <div className="-mx-2 flex flex-col py-2">
      {exercises?.map((exercise) => (
        <Button
          variant="ghost"
          key={exercise._id}
          className="flex h-auto w-full justify-start rounded-none p-2"
          onPress={() => onSelect && onSelect(exercise)}
        >
          <div className="w-full">
            <div className="flex flex-row items-center gap-2">
              {/* v2 size="lg" was 56px; v3 lg is 48px, so size-14 restores it. */}
              <ExerciseAvatar
                name={exercise.name}
                imageURL={exercise.imageURL}
                size="lg"
                className="size-14"
              />
              <div className="flex max-w-64 flex-col items-start text-left">
                <span className="w-full truncate whitespace-nowrap">
                  {exercise.name}
                </span>
                <span className="text-foreground/60 w-full truncate whitespace-nowrap">
                  {exercise.muscleGroups
                    .toSorted((a, b) => b.weight - a.weight)
                    .map((mg) => mg.muscleGroup)
                    .join(", ")}
                </span>
              </div>
              <ChevronRight aria-hidden="true" className="ml-auto shrink-0" />
            </div>
          </div>
        </Button>
      ))}
    </div>
  );
}
