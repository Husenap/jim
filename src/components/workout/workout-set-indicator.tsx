import { WorkoutDetailsType } from "@/convex/workouts";
import { cn, Pressable } from "@heroui/react";

// Light-theme variants are darkened to ≥4.5:1 on light backgrounds. The
// `dark:` variants are lightened to ≥4.5:1 on the darkest done-row
// completion bands (55% `--completion` over dark `--surface`); the letters
// render at 18px bold, which is below the large-text threshold.
export const colorWarmup = "text-[#8a5a00] dark:text-[#ffecab]";
export const colorDrop = "text-[#0369a1] dark:text-[#d6f2ff]";
export const colorFailure = "text-[#b91c1c] dark:text-[#ffe8e1]";

export default function WorkoutSetIndicator({
  index,
  sets,
  onPress,
}: {
  index: number;
  sets: WorkoutDetailsType["workout"]["exercises"][0]["sets"];
  onPress?: () => void;
}) {
  const set = sets[index];

  return (
    <Pressable onPress={onPress} isDisabled={!onPress}>
      <div
        role={onPress ? "button" : undefined}
        aria-label={
          onPress
            ? `Set ${index + 1}, ${
                {
                  warmup: "Warm Up Set",
                  normal: "Normal Set",
                  failure: "Failure Set",
                  drop: "Drop Set",
                }[set.type]
              }. Change set type.`
            : undefined
        }
        className={cn("-m-3 min-w-6 p-3 text-center text-lg font-bold", {
          [colorWarmup]: set.type === "warmup",
          [colorDrop]: set.type === "drop",
          [colorFailure]: set.type === "failure",
          "focus-visible:outline-foreground focus-visible:outline-2 focus-visible:outline-offset-2":
            onPress !== undefined,
        })}
      >
        {set.type === "normal"
          ? sets.reduce(
              (acc, cur, ind) =>
                acc + Number(ind <= index && cur.type !== "warmup"),
              0,
            )
          : set.type[0].toUpperCase()}
      </div>
    </Pressable>
  );
}
