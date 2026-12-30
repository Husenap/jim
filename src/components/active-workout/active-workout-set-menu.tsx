import { useActiveWorkoutContext } from "@/components/active-workout/active-workout-context";
import { SetRowType } from "@/components/active-workout/active-workout-types";
import DrawerMenu from "@/components/drawer-menu/drawer-menu";
import DrawerMenuContent from "@/components/drawer-menu/drawer-menu-content";
import DrawerMenuTrigger from "@/components/drawer-menu/drawer-menu-trigger";
import { SetType } from "@/convex/schema";
import { cn, MenuItem, Pressable } from "@heroui/react";
import { X } from "lucide-react";

// Light-theme variants are darkened to ≥4.5:1 on light backgrounds. The
// `dark:` variants are lightened to ≥4.5:1 on the darkest done-row
// completion bands (55% `--completion` over dark `--surface`); the letters
// render at 18px bold, which is below the large-text threshold.
const colorWarmup = "text-[#8a5a00] dark:text-[#ffecab]";
const colorDrop = "text-[#0369a1] dark:text-[#d6f2ff]";
const colorFailure = "text-[#b91c1c] dark:text-[#ffe8e1]";

const setTypeButtons: {
  color: string;
  shortLabel: string;
  label: string;
  value: SetType;
}[] = [
  {
    color: colorWarmup,
    shortLabel: "W",
    label: "Warm Up Set",
    value: "warmup",
  },
  {
    color: "text-foreground",
    shortLabel: "1",
    label: "Normal Set",
    value: "normal",
  },
  {
    color: colorFailure,
    shortLabel: "F",
    label: "Failure Set",
    value: "failure",
  },
  {
    color: colorDrop,
    shortLabel: "D",
    label: "Drop Set",
    value: "drop",
  },
];

function SetIndicator({
  item,
  rows,
  isOwner,
  onPress,
}: {
  item: SetRowType;
  rows: SetRowType[];
  isOwner: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} isDisabled={!onPress}>
      <div
        role={onPress ? "button" : undefined}
        aria-label={
          onPress
            ? `Set ${item.index + 1}, ${setTypeButtons.find((b) => b.value === item.set.type)?.label ?? item.set.type}. Change set type.`
            : undefined
        }
        className={cn("-m-3 min-w-6 p-3 text-center text-lg font-bold", {
          [colorWarmup]: item.set.type === "warmup",
          [colorDrop]: item.set.type === "drop",
          [colorFailure]: item.set.type === "failure",
          "cursor-pointer": isOwner,
          "focus-visible:outline-foreground focus-visible:outline-2 focus-visible:outline-offset-2":
            onPress !== undefined,
        })}
      >
        {item.set.type === "normal"
          ? rows.reduce(
              (acc, cur, ind) =>
                acc + Number(ind <= item.index && cur.set.type !== "warmup"),
              0,
            )
          : item.set.type[0].toUpperCase()}
      </div>
    </Pressable>
  );
}

export default function ActiveWorkoutSetMenu({
  item,
  rows,
  exerciseIndex,
}: {
  item: SetRowType;
  rows: SetRowType[];
  exerciseIndex: number;
}) {
  const { activeWorkout, isOwner, updateSet, removeSet } =
    useActiveWorkoutContext();

  if (!isOwner) {
    return <SetIndicator item={item} rows={rows} isOwner={isOwner} />;
  }

  return (
    <>
      <DrawerMenu>
        <DrawerMenuTrigger>
          <SetIndicator item={item} rows={rows} isOwner={isOwner} />
        </DrawerMenuTrigger>
        <DrawerMenuContent ariaLabel="Set Menu">
          <>
            {setTypeButtons.map(({ color, shortLabel, label, value }) => (
              <MenuItem
                key={value}
                id={value}
                textValue={label}
                onAction={() =>
                  updateSet({
                    id: activeWorkout!._id,
                    exerciseIndex,
                    setIndex: item.index,
                    setData: { type: value },
                  })
                }
              >
                <span
                  className={cn("w-6 text-center text-lg font-bold", color)}
                >
                  {shortLabel}
                </span>
                {label}
              </MenuItem>
            ))}
            <MenuItem
              key="delete"
              id="delete"
              variant="danger"
              className="text-danger"
              textValue="Remove Set"
              onAction={() =>
                removeSet({
                  id: activeWorkout!._id,
                  exerciseIndex,
                  setIndex: item.index,
                })
              }
            >
              <X />
              Remove Set
            </MenuItem>
          </>
        </DrawerMenuContent>
      </DrawerMenu>
    </>
  );
}
