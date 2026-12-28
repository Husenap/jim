import DrawerMenu from "@/components/drawer-menu/drawer-menu";
import DrawerMenuContent from "@/components/drawer-menu/drawer-menu-content";
import GetSupersetColor from "@/utils/workout/superset";
import { cn, MenuItem } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";
import { Check } from "lucide-react";

type Exercise = {
  name: string;
  superset?: number;
};

const supersetBarColors: Record<ReturnType<typeof GetSupersetColor>, string> = {
  accent: "bg-accent",
  default: "bg-default",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
};

export default function SupersetDrawer({
  disclosure,
  exerciseIndex,
  onSelect,
  exercises,
}: {
  disclosure: UseOverlayStateReturn;
  exerciseIndex: number;
  onSelect: (selectedExercise: number) => void;
  exercises: Exercise[];
}) {
  return (
    <DrawerMenu disclosure={disclosure}>
      <DrawerMenuContent
        ariaLabel={"Superset Menu"}
        closeOnSelect={(key) => Number(key) !== exerciseIndex}
      >
        {exercises!.map((exercise, index) => (
          <MenuItem
            key={index}
            id={index}
            textValue={exercise.name}
            // Tapping the current exercise is a no-op by design: it is
            // marked with a Check, and the drawer stays open until a
            // partner exercise is picked (see closeOnSelect above).
            onAction={
              exerciseIndex !== index ? () => onSelect(index) : undefined
            }
          >
            <span className="flex w-full flex-row items-center gap-2">
              {exercise.superset !== undefined ? (
                <span
                  className={cn(
                    "h-5 w-1 rounded-full",
                    supersetBarColors[GetSupersetColor(exercise.superset)],
                  )}
                />
              ) : (
                <span className="h-5 w-1" />
              )}
              <span className="flex-1">{exercise.name}</span>
              {index === exerciseIndex && <Check className="text-accent" />}
            </span>
          </MenuItem>
        ))}
      </DrawerMenuContent>
    </DrawerMenu>
  );
}
