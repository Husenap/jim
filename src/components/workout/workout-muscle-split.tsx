"use client";

import { usePostContext } from "@/components/post/post-context";
import { TypographyH2 } from "@/components/typography";
import { Button, Label, ProgressBar } from "@heroui/react";
import { useMemo, useState } from "react";

export default function WorkoutMuscleSplit() {
  const [showMore, setShowMore] = useState(false);

  const { workout } = usePostContext();

  const sums = useMemo(() => {
    const muscleGroupSum = new Map<string, number>();

    for (const exercise of workout?.exercises ?? []) {
      if (exercise.sets.length <= 0) continue;

      for (const muscleGroup of exercise.exercise.muscleGroups) {
        let sum = muscleGroupSum.get(muscleGroup.muscleGroup) ?? 0;
        sum += muscleGroup.weight * exercise.sets.length;
        muscleGroupSum.set(muscleGroup.muscleGroup, sum);
      }
    }

    const totalSum = Array.from(muscleGroupSum.values()).reduce(
      (a, b) => a + b,
      0,
    );

    const split = Array.from(muscleGroupSum.entries())
      .map(([k, v]) => [k, v / totalSum] as [string, number])
      .toSorted(([, v1], [, v2]) => v2 - v1);

    const factors = Array.from(split.map(([, v]) => v));

    return {
      split,
      maxFactor: Math.max(...[...factors]),
    };
  }, [workout]);

  if (!workout) return <></>;

  return (
    <>
      <TypographyH2>Muscle Split</TypographyH2>

      {(showMore || sums.split.length <= 3
        ? sums.split
        : sums.split.slice(0, 3)
      ).map(([k, v]) => (
        <ProgressBar
          minValue={0}
          maxValue={sums.maxFactor}
          value={v}
          valueLabel={new Intl.NumberFormat("en-US", {
            style: "percent",
          }).format(v)}
          key={k}
        >
          <Label>{k}</Label>
          <ProgressBar.Output />
          <ProgressBar.Track>
            <ProgressBar.Fill className="bg-linear-to-r from-red-500 via-purple-500 to-blue-500" />
          </ProgressBar.Track>
        </ProgressBar>
      ))}
      {sums.split.length > 3 && (
        <Button
          variant="ghost"
          size="sm"
          onPress={() => setShowMore(!showMore)}
          className="text-purple-600 dark:text-purple-400"
        >
          {showMore ? "Show Less" : "Show More"}
        </Button>
      )}
    </>
  );
}
