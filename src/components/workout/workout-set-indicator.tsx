import { WorkoutDetailsType } from "@/convex/workouts";
import { cn, Pressable } from "@heroui/react";

// Set-type colors: one distinct, saturated hue per type in both themes
// (amber = warm up, red = failure, sky = drop). Light uses the darker
// 700 shade (5.0–6.5:1 on white); dark uses the brighter 400 shade
// (6.4–10.6:1 on dark surfaces). A saturated red/sky cannot reach 4.5:1
// on the teal done-row band without going pastel, so done rows in dark
// mode trade band contrast for vividness.
export const colorWarmup = "text-[#b45309] dark:text-[#fbbf24]";
export const colorDrop = "text-[#0369a1] dark:text-[#38bdf8]";
export const colorFailure = "text-[#b91c1c] dark:text-[#f87171]";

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
