"use client";

import { useExercisesContext } from "@/components/exercise-list/exercises-context";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import { TypographyH2 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { Doc } from "@/convex/_generated/dataModel";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { Avatar, Button } from "@heroui/react";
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
              {/* No Avatar.Fallback: imageless exercises must show the
                  plain grey circle (bg-default) like v2, not initials. */}
              {/* v2 size="lg" was 56px; v3 lg is 48px, so size-14 restores it. */}
              <Avatar size="lg" className="size-14">
                <Avatar.Image
                  src={exercise.imageURL ?? "/favicon.ico"}
                  alt={exercise.name}
                />
              </Avatar>
              <div className="flex max-w-64 flex-col items-start text-left">
                <h2 className="w-full overflow-hidden text-ellipsis">
                  {exercise.name}
                </h2>
                <span className="text-foreground/60 w-full overflow-hidden text-ellipsis">
                  {exercise.muscleGroups
                    .toSorted((a, b) => b.weight - a.weight)
                    .map((mg) => mg.muscleGroup)
                    .join(", ")}
                </span>
              </div>
              <ChevronRight className="ml-auto shrink-0" />
            </div>
          </div>
        </Button>
      ))}
    </div>
  );
}
