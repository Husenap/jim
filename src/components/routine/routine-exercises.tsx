"use client";

import { useRoutineContext } from "@/components/routine/routine-context";
import RoutineExerciseMenu from "@/components/routine/routine-exercise-menu";
import GetSupersetColor, {
  supersetRingClasses,
} from "@/utils/workout/superset";
import { Avatar, Button } from "@heroui/react";
import { ChevronDown, ChevronUp } from "lucide-react";

export default function RoutineExercises() {
  const { exercises, setExercises } = useRoutineContext();

  const moveExercise = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= exercises.length) {
      return;
    }
    const next = [...exercises];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    setExercises(next);
  };

  return (
    <div className="-mx-2 flex flex-col py-2">
      {exercises.map((item, index) => {
        return (
          <div
            key={item.id}
            className="hover:bg-surface-secondary bg-background flex flex-row items-center justify-between p-2"
          >
            <div className="flex flex-row items-center gap-2">
              <Avatar
                color={
                  item.superset !== undefined
                    ? GetSupersetColor(item.superset)
                    : undefined
                }
                size="md"
                className={
                  item.superset !== undefined
                    ? `ring-offset-background ring-2 ring-offset-2 ${supersetRingClasses[GetSupersetColor(item.superset)]}`
                    : undefined
                }
              >
                <Avatar.Image
                  src={item.exercise.imageURL}
                  alt={item.exercise.name}
                />
                <Avatar.Fallback>
                  {item.exercise.name.slice(0, 2).toUpperCase()}
                </Avatar.Fallback>
              </Avatar>
              <div className="flex flex-col items-start">
                <h2>{item.exercise.name}</h2>
                <span className="text-foreground/60">
                  {item.exercise.muscleGroups[0]?.muscleGroup}
                </span>
              </div>
            </div>
            <div className="flex flex-row items-center gap-1">
              <Button
                isIconOnly
                variant="tertiary"
                size="sm"
                isDisabled={index === 0}
                aria-label={`Move ${item.exercise.name} up`}
                onPress={() => moveExercise(index, -1)}
              >
                <ChevronUp />
              </Button>
              <Button
                isIconOnly
                variant="tertiary"
                size="sm"
                isDisabled={index === exercises.length - 1}
                aria-label={`Move ${item.exercise.name} down`}
                onPress={() => moveExercise(index, 1)}
              >
                <ChevronDown />
              </Button>
              <RoutineExerciseMenu exerciseIndex={index} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
