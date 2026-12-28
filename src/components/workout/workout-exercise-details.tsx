import {
  SetRowColumnKey,
  SetRowType,
} from "@/components/active-workout/active-workout-types";
import { usePostContext } from "@/components/post/post-context";
import { TypographyH2 } from "@/components/typography";
import WorkoutSetIndicator from "@/components/workout/workout-set-indicator";
import { type WorkoutDetailsType } from "@/convex/workouts";
import { isBodyweightExercise } from "@/utils/workout/exercise";
import GetSupersetColor, {
  supersetRingClasses,
} from "@/utils/workout/superset";
import { Avatar, Table } from "@heroui/react";
import { Dumbbell } from "lucide-react";
import { useCallback } from "react";

export default function WorkoutExerciseDetails() {
  const { workout } = usePostContext();

  if (!workout) return <></>;

  return (
    <>
      <TypographyH2>Workout</TypographyH2>

      <div className="flex flex-col gap-4 pb-32">
        {workout.exercises.map((e, i) => (
          <div key={i}>
            <Exercise exercise={e} />
          </div>
        ))}
      </div>
    </>
  );
}

function Exercise({
  exercise,
}: {
  exercise: WorkoutDetailsType["workout"]["exercises"][0];
}) {
  return (
    <div className="-mx-2 flex flex-col gap-2 p-2">
      <div className="flex flex-row items-center gap-2">
        <Avatar
          color={
            exercise.superset !== undefined
              ? GetSupersetColor(exercise.superset)
              : undefined
          }
          size="sm"
          className={
            exercise.superset !== undefined
              ? `ring-2 ${supersetRingClasses[GetSupersetColor(exercise.superset)]}`
              : undefined
          }
        >
          {exercise.exercise.imageURL && (
            <Avatar.Image src={exercise.exercise.imageURL} />
          )}
          <Avatar.Fallback>
            <Dumbbell />
          </Avatar.Fallback>
        </Avatar>
        <span className="flex-1">{exercise.exercise.name}</span>
        {isBodyweightExercise(exercise.exercise.exerciseType) && (
          <>
            <span className="text-foreground/60 text-xs">
              {Math.round((exercise.exercise.bodyweightFactor ?? 1) * 100)}% BW
            </span>
          </>
        )}
      </div>
      {exercise.note && (
        <span className="text-foreground/60 text-sm font-semibold">
          {exercise.note}
        </span>
      )}
      {<ExerciseSet exercise={exercise} />}
    </div>
  );
}

function ExerciseSet({
  exercise,
}: {
  exercise: WorkoutDetailsType["workout"]["exercises"][0];
}) {
  const { exercise: e, sets } = exercise;

  const columns: { key: string; label: string }[] = [];
  columns.push({ key: "type", label: "SET" });
  switch (e.exerciseType) {
    case "weight & reps":
      columns.push({ key: "weight_reps", label: "WEIGHT & REPS" });
      break;
    case "weighted bodyweight":
      columns.push({ key: "weight_reps", label: "WEIGHT & REPS" });
      break;
    case "assisted bodyweight":
      columns.push({ key: "weight_reps", label: "ASSIST & REPS" });
      break;
    case "bodyweight reps":
      columns.push({ key: "reps", label: "REPS" });
      break;
  }
  columns.push({ key: "padding", label: "" });

  const rows = sets.map((set, i) => ({
    set,
    index: i,
  }));

  const renderCell = useCallback(
    (item: SetRowType, columnKey: string) => {
      switch (columnKey) {
        case "type":
          return <WorkoutSetIndicator index={item.index} sets={sets} />;
        case "weight_reps":
          return (
            <div className="text-nowrap">
              {`${item.set["weight"]}kg x ${item.set["reps"]} reps`}
            </div>
          );
        case "reps":
          return (
            <div className="text-nowrap">{`${item.set["reps"]} reps`}</div>
          );
        default:
          return <div />;
      }
    },
    [sets],
  );

  return (
    <>
      <Table variant="secondary" className="w-full">
        <Table.ScrollContainer>
          <Table.Content className="w-full table-fixed" aria-label="Sets">
            <Table.Header>
              {columns.map((column, index) => (
                <Table.Column
                  key={column.key}
                  id={column.key}
                  isRowHeader={index === 0}
                  className={
                    {
                      type: "w-10 px-2",
                      weight_reps: "px-2",
                      reps: "px-2",
                      padding: "w-10 px-2",
                    }[column.key] +
                    // v2 header: transparent with a bottom border only
                    // (isStriped zebra restored on rows below).
                    " border-separator rounded-s-none rounded-e-none border-b bg-transparent"
                  }
                >
                  {column.label}
                </Table.Column>
              ))}
            </Table.Header>
            <Table.Body items={rows}>
              {(item) => (
                <Table.Row
                  key={item.index}
                  id={item.index}
                  className={item.index % 2 === 1 ? "bg-default/40" : undefined}
                >
                  {columns.map((column) => (
                    <Table.Cell key={column.key}>
                      {renderCell(
                        item,
                        column.key as unknown as SetRowColumnKey,
                      )}
                    </Table.Cell>
                  ))}
                </Table.Row>
              )}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
    </>
  );
}
