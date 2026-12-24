import DrawerMenu from "@/components/drawer-menu/drawer-menu";
import DrawerMenuContent from "@/components/drawer-menu/drawer-menu-content";
import DrawerMenuTrigger from "@/components/drawer-menu/drawer-menu-trigger";
import ExercisesDrawer from "@/components/exercise-list/exercises-drawer";
import { useRoutineContext } from "@/components/routine/routine-context";
import SupersetDrawer from "@/components/superset/superset-drawer";
import { Doc } from "@/convex/_generated/dataModel";
import { Button, MenuItem, useDisclosure } from "@heroui/react";
import { Ellipsis, Plus, Replace, X } from "lucide-react";

export default function RoutineExerciseMenu({
  exerciseIndex,
}: {
  exerciseIndex: number;
}) {
  const replaceDisclosure = useDisclosure();
  const supersetDisclosure = useDisclosure();
  const { exercises, setExercises } = useRoutineContext();

  const exercise = exercises[exerciseIndex];

  const onSelect = (e: Doc<"exercises">) => {
    setExercises(
      exercises.map((props, index) =>
        index === exerciseIndex ? { ...props, exercise: e } : { ...props },
      ),
    );
  };

  // Pure variant: returns a new array with the sole member of `superset`
  // (if there is exactly one) cleared, instead of mutating `exercises`.
  const removeSupersetIfSingle = (
    list: typeof exercises,
    superset?: number,
  ) => {
    const count = list.reduce(
      (acc, e) => acc + (e.superset === superset ? 1 : 0),
      0,
    );
    if (count !== 1) {
      return list;
    }
    return list.map((e) =>
      e.superset === superset ? { ...e, superset: undefined } : e,
    );
  };

  const updateSuperset = (exerciseIndex: number, withIndex?: number) => {
    let next = exercises.map((e) => ({ ...e }));
    if (withIndex !== undefined) {
      if (next[withIndex].superset === undefined) {
        const newSupersetIndex =
          Math.max(...next.map((e) => e.superset ?? -1)) + 1;
        next[exerciseIndex] = {
          ...next[exerciseIndex],
          superset: newSupersetIndex,
        };
        next[withIndex] = {
          ...next[withIndex],
          superset: newSupersetIndex,
        };
      } else {
        next[exerciseIndex] = {
          ...next[exerciseIndex],
          superset: next[withIndex].superset,
        };
      }
    } else {
      const superset = next[exerciseIndex].superset;
      next[exerciseIndex] = { ...next[exerciseIndex], superset: undefined };
      next = removeSupersetIfSingle(next, superset);
    }
    setExercises(next);
  };

  return (
    <>
      <DrawerMenu>
        <DrawerMenuTrigger>
          <Button isIconOnly variant="light" size="md">
            <Ellipsis size={20} />
          </Button>
        </DrawerMenuTrigger>
        <DrawerMenuContent ariaLabel="Exercise Menu">
          <MenuItem
            startContent={<Replace />}
            key="replace"
            title="Replace Exercise"
            onPress={() => {
              replaceDisclosure.onOpen();
            }}
          />
          {exercise.superset !== undefined ? (
            <MenuItem
              startContent={<X />}
              key="remove-superset"
              title="Remove from Superset"
              onPress={() => {
                updateSuperset(exerciseIndex, undefined);
              }}
            />
          ) : (
            <MenuItem
              startContent={<Plus />}
              key="add-superset"
              title="Add to Superset"
              onPress={supersetDisclosure.onOpen}
            />
          )}
          <MenuItem
            startContent={<X />}
            key="delete"
            color="danger"
            className="text-danger"
            title="Remove Exercise"
            onPress={() => {
              const removedExercise = exercises[exerciseIndex];
              if (!removedExercise) {
                return;
              }
              const next = exercises.filter(
                (_, index) => index !== exerciseIndex,
              );
              setExercises(
                removedExercise.superset !== undefined
                  ? removeSupersetIfSingle(next, removedExercise.superset)
                  : next,
              );
            }}
          />
        </DrawerMenuContent>
      </DrawerMenu>

      <ExercisesDrawer
        title="Replace Exercise"
        onSelect={onSelect}
        disclosure={replaceDisclosure}
      />

      <SupersetDrawer
        disclosure={supersetDisclosure}
        exerciseIndex={exerciseIndex}
        onSelect={(index) => updateSuperset(exerciseIndex, index)}
        exercises={exercises!.map((e) => ({
          name: e.exercise.name,
          superset: e.superset,
        }))}
      />
    </>
  );
}
