"use client";

import { useActiveWorkoutContext } from "@/components/active-workout/active-workout-context";
import ActiveWorkoutBodyweightModal from "@/components/active-workout/active-workout-bodyweight-modal";
import ExerciseMenu from "@/components/active-workout/active-workout-exercise-menu";
import ActiveWorkoutSetMenu from "@/components/active-workout/active-workout-set-menu";
import SwipeableSetRow from "@/components/active-workout/swipeable-set-row";
import {
  SetRowColumnKey,
  SetRowType,
} from "@/components/active-workout/active-workout-types";
import ExercisesDrawer from "@/components/exercise-list/exercises-drawer";
import ExerciseAvatar from "@/components/exercise-avatar";
import FullscreenSpinner from "@/components/fullscreen-spinner";
import DebouncedInput from "@/components/input/debounced-input";
import { ExerciseFieldsType, ExerciseSetType } from "@/convex/schema";
import { classifyLiveLoadError } from "@/utils/live-load-error";
import { zap } from "@/utils/vibration";
import {
  isBodyweightExercise,
  setDetailString,
} from "@/utils/workout/exercise";
import GetSupersetColor, {
  supersetRingClasses,
} from "@/utils/workout/superset";
import {
  Button,
  Checkbox,
  cn,
  Modal,
  Pressable,
  Tooltip,
  useOverlayState,
} from "@heroui/react";
import { Check, Plus, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, type ReactNode } from "react";

function AlwaysOpenModal({
  state,
  title,
  children,
}: {
  state: ReturnType<typeof useOverlayState>;
  title: string;
  children: ReactNode;
}) {
  return (
    <Modal state={state}>
      <Modal.Backdrop isDismissable={false}>
        <Modal.Container placement="center">
          <Modal.Dialog>
            <Modal.Header>
              <Modal.Heading>{title}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>{children}</Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

export default function Live() {
  const {
    activeWorkout,
    loadError,
    exercises,
    isOwner,
    updateNote,
    addExercise,
  } = useActiveWorkoutContext();
  const { replace } = useRouter();
  // Always-open modals for the load-error / finished states: the drawer
  // never closes, so a default-open overlay state is enough.
  const alwaysOpen = useOverlayState({ defaultOpen: true });
  // Owned here (not in ExerciseMenu) so both the exercise menu and the
  // warning triangle next to bodyweight exercises can open it.
  const bodyweightDisclosure = useOverlayState();

  if (loadError) {
    // The queries report errors as state instead of throwing; only
    // the owner-or-follower gate (#110) is an access problem — any
    // other failure is a generic load error.
    const unauthorized = classifyLiveLoadError(loadError) === "unauthorized";
    return (
      <AlwaysOpenModal
        state={alwaysOpen}
        title={
          unauthorized
            ? "You don't have access to this workout"
            : "Something went wrong"
        }
      >
        {unauthorized ? (
          <p>
            Live workouts are only visible to the owner and their followers.
            Follow the workout&apos;s owner to watch it here.
          </p>
        ) : (
          <p>This workout couldn&apos;t be loaded. Please try again.</p>
        )}
        <div className="flex gap-2">
          {!unauthorized && (
            <Button
              variant="secondary"
              className="text-foreground"
              onPress={() => window.location.reload()}
            >
              Try again
            </Button>
          )}
          <Button onPress={() => replace("/home")} variant="primary">
            Exit
          </Button>
        </div>
      </AlwaysOpenModal>
    );
  }

  if (activeWorkout === undefined) {
    return <FullscreenSpinner />;
  }

  if (activeWorkout === null) {
    return (
      <AlwaysOpenModal state={alwaysOpen} title="Workout is finished!">
        <Button onPress={() => replace("/home")} variant="primary">
          Exit
        </Button>
      </AlwaysOpenModal>
    );
  }

  // Ownership is tri-state (#129): don't render owner/spectate UI
  // until `users.current` has resolved, or the owner would flash
  // the read-only spectate view.
  if (isOwner === undefined) {
    return <FullscreenSpinner />;
  }

  return (
    <div className="flex flex-col gap-8 pb-32">
      <ActiveWorkoutBodyweightModal disclosure={bodyweightDisclosure} />
      {exercises?.map((e, i) => (
        <div key={i}>
          <div className="flex flex-col gap-2">
            <div className="flex flex-row items-center gap-2">
              <ExerciseAvatar
                name={e.exercise.name}
                imageURL={e.exercise.imageURL}
                size="sm"
                color={
                  e.superset !== undefined
                    ? GetSupersetColor(e.superset)
                    : undefined
                }
                className={
                  e.superset !== undefined
                    ? `ring-offset-background ring-2 ring-offset-2 ${supersetRingClasses[GetSupersetColor(e.superset)]}`
                    : undefined
                }
              />
              <span className="flex-1">{e.exercise.name}</span>
              {isBodyweightExercise(e.exercise.exerciseType) && (
                <>
                  <span className="text-foreground/70 text-xs">
                    {Math.round((e.exercise.bodyweightFactor ?? 1) * 100)}% BW
                  </span>
                  {isOwner &&
                    (!activeWorkout.bodyweight ||
                      activeWorkout.bodyweight <= 0) && (
                      <Tooltip>
                        <Tooltip.Trigger>
                          <Button
                            isIconOnly
                            variant="ghost"
                            aria-label="No bodyweight set"
                            onPress={bodyweightDisclosure.open}
                          >
                            <TriangleAlert className="text-warning" />
                          </Button>
                        </Tooltip.Trigger>
                        <Tooltip.Content placement="left">
                          No Bodyweight
                        </Tooltip.Content>
                      </Tooltip>
                    )}
                </>
              )}
              {isOwner && (
                <ExerciseMenu
                  exerciseIndex={i}
                  onUpdateBodyweight={bodyweightDisclosure.open}
                />
              )}
            </div>
            {isOwner ? (
              <DebouncedInput
                aria-label="Exercise note"
                placeholder={e.previous.note ?? "Add a note…"}
                isMultiLine
                value={e.note ?? ""}
                onValueChange={(v) =>
                  v !== (e.note ?? "") &&
                  updateNote({
                    id: activeWorkout!._id,
                    exerciseIndex: i,
                    note: v.length > 0 ? v : undefined,
                  })
                }
              />
            ) : (
              e.note && (
                <span className="text-foreground/70 text-sm font-semibold">
                  {e.note}
                </span>
              )
            )}
            <ExerciseSet
              exerciseIndex={i}
              isMutable={isOwner}
              exercise={e.exercise}
              previousSets={e.previous.sets}
              sets={e.sets}
            />
          </div>
        </div>
      ))}
      {isOwner && (
        <ExercisesDrawer
          title="Add Exercise"
          onSelect={(e) =>
            addExercise({ workoutId: activeWorkout._id, exerciseId: e._id })
          }
        >
          {(onOpen) => (
            <Button
              onPress={() => {
                zap();
                onOpen();
              }}
              variant="primary"
              fullWidth
            >
              <Plus /> Add exercise
            </Button>
          )}
        </ExercisesDrawer>
      )}
    </div>
  );
}

function ExerciseSet({
  exercise,
  sets,
  isMutable = false,
  exerciseIndex,
  previousSets,
}: {
  exercise: ExerciseFieldsType;
  sets: ExerciseSetType["sets"];
  isMutable?: boolean;
  exerciseIndex: number;
  previousSets: ExerciseSetType["sets"] | undefined;
}) {
  const { activeWorkout, updateSet, addSet, removeSet } =
    useActiveWorkoutContext();

  const columns: Array<{ key: SetRowColumnKey; label: ReactNode }> = [];
  columns.push({ key: "type", label: "SET" });
  columns.push({ key: "previous", label: "PREVIOUS" });
  switch (exercise.exerciseType) {
    case "weight & reps":
      columns.push({ key: "weight", label: "KG" });
      columns.push({ key: "reps", label: "REPS" });
      break;
    case "weighted bodyweight":
      columns.push({ key: "weight", label: "+KG" });
      columns.push({ key: "reps", label: "REPS" });
      break;
    case "assisted bodyweight":
      columns.push({ key: "weight", label: "-KG" });
      columns.push({ key: "reps", label: "REPS" });
      break;
    case "bodyweight reps":
      columns.push({ key: "reps", label: "REPS" });
      break;
  }

  if (isMutable) {
    columns.push({
      key: "done",
      label: (
        <div className="flex justify-end">
          <Check />
        </div>
      ),
    });
  }

  const rows = sets.map((set, i) => ({
    set,
    index: i,
  }));

  const renderCell = useCallback(
    (item: SetRowType, columnKey: SetRowColumnKey) => {
      switch (columnKey) {
        case "type":
          return (
            <ActiveWorkoutSetMenu
              item={item}
              rows={rows}
              exerciseIndex={exerciseIndex}
            />
          );
        case "previous":
          if (previousSets && item.index < previousSets.length) {
            return (
              <Pressable
                isDisabled={!isMutable}
                onPress={
                  isMutable
                    ? () =>
                        updateSet({
                          id: activeWorkout!._id,
                          exerciseIndex,
                          setIndex: item.index,
                          setData: {
                            reps: previousSets[item.index].reps,
                            weight: previousSets[item.index].weight,
                            type: previousSets[item.index].type,
                          },
                        })
                    : undefined
                }
              >
                <div
                  role={isMutable ? "button" : undefined}
                  aria-label={
                    isMutable
                      ? `Copy previous set values for set ${item.index + 1}`
                      : undefined
                  }
                  className={cn("text-foreground/70 text-nowrap", {
                    "focus-visible:outline-foreground focus-visible:outline-2 focus-visible:outline-offset-2":
                      isMutable,
                  })}
                >
                  {setDetailString(previousSets[item.index])}
                </div>
              </Pressable>
            );
          } else {
            return <div className="text-foreground/70">-</div>;
          }
        case "reps":
        case "weight":
          return (
            <DebouncedInput
              aria-label={`${columnKey === "reps" ? "Reps" : "Weight"} for set ${item.index + 1}`}
              // v2 flat inputs were opaque (bg-default-100 / zinc-800);
              // v3 `secondary` uses translucent --fill, which lets the
              // green/zebra row show through. Pin the opaque --default.
              // No max-w: the input fills its column (v2 stretched too).
              className="bg-default w-full font-black"
              numberOnly
              autoSelect
              allowDecimals={columnKey === "weight"}
              isReadOnly={!isMutable}
              onValueChange={
                isMutable
                  ? (v) => {
                      // An emptied cell clears the stored value (`null`);
                      // a non-finite parse (e.g. a lone ".") is skipped
                      // outright — defence in depth, since updateSetData
                      // already treats non-finite values as "no change".
                      const parsed =
                        v.trim() === ""
                          ? null
                          : columnKey === "reps"
                            ? parseInt(v)
                            : parseFloat(v);
                      if (parsed !== null && !Number.isFinite(parsed)) {
                        return;
                      }
                      updateSet({
                        id: activeWorkout!._id,
                        exerciseIndex,
                        setIndex: item.index,
                        setData: { [columnKey]: parsed },
                      });
                    }
                  : undefined
              }
              value={item.set[columnKey]?.toString() ?? ""}
              placeholder={
                item.index > 0
                  ? (rows[item.index - 1]?.set[columnKey]?.toString() ?? "0")
                  : "0"
              }
            />
          );
        case "done":
          return (
            <div className="flex justify-end">
              <Checkbox
                className="done-checkbox"
                aria-label={`Mark set ${item.index + 1} as done`}
                isSelected={item.set.done}
                onChange={(v) => {
                  zap();
                  updateSet({
                    id: activeWorkout!._id,
                    exerciseIndex,
                    setIndex: item.index,
                    setData: {
                      done: v,
                    },
                  });
                }}
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                </Checkbox.Content>
              </Checkbox>
            </div>
          );
        default:
          return item[columnKey];
      }
    },
    [isMutable, rows, activeWorkout, exerciseIndex, previousSets, updateSet],
  );

  // CSS-grid replacement for the HeroUI `Table` (a real <table> whose
  // rows can't translate): same grid/row/columnheader roles and cell
  // order, so the E2E helpers keep working, but rows can swipe.
  // Fixed 40px/96px first columns; weight/reps share the remainder.
  const flexibleColumns = columns.filter(
    (column) => column.key === "weight" || column.key === "reps",
  ).length;
  const gridTemplateColumns = [
    "2.5rem",
    "6rem",
    ...(flexibleColumns > 0
      ? [`repeat(${flexibleColumns}, minmax(0, 1fr))`]
      : []),
    ...(isMutable ? ["2.5rem"] : []),
  ].join(" ");

  return (
    <>
      {/* Cancel PageContainer's px-2 (v2 used `-mx-2 w-auto` here):
          w-full alone stays 374px under the flex parent's negative
          margins, so widen explicitly to span edge to edge. */}
      <div
        role="grid"
        aria-label={`Sets for ${exercise.name}`}
        className="-mx-2 w-[calc(100%+1rem)]"
      >
        <div role="row" className="grid" style={{ gridTemplateColumns }}>
          {columns.map((column) => (
            <div
              key={column.key}
              role="columnheader"
              className="border-separator bg-surface-secondary text-foreground/70 border-b px-2 py-2.5 text-start text-xs font-medium"
            >
              {column.label}
            </div>
          ))}
        </div>
        <div role="rowgroup">
          {rows.map((item) => (
            <SwipeableSetRow
              key={item.index}
              isSwipeable={isMutable}
              gridTemplateColumns={gridTemplateColumns}
              done={item.set.done}
              rowIndex={item.index}
              deleteLabel={`Delete set ${item.index + 1}`}
              onDelete={() => {
                zap();
                removeSet({
                  id: activeWorkout!._id,
                  exerciseIndex,
                  setIndex: item.index,
                });
              }}
            >
              {columns.map((column) => (
                // Zebra striping lives on the cells, layered over the
                // row background — done rows included. v3's --default
                // (94% light / 27.4% dark) is too close to the page
                // background to read at 40%, so non-done rows use a
                // calibrated zinc overlay instead; done rows keep
                // bg-default/40, which layered over the green matched v2.
                <div
                  key={column.key}
                  role="gridcell"
                  className={cn(
                    // Flex-centred: the v3 Table's <td> centred content
                    // vertically; a plain block cell top-aligns it.
                    "border-separator-tertiary/50 flex min-w-0 items-center border-b px-2 py-2",
                    {
                      "bg-default/40": item.index % 2 === 1 && item.set.done,
                      "bg-zinc-300/50 dark:bg-zinc-800/60":
                        item.index % 2 === 1 && !item.set.done,
                    },
                  )}
                >
                  {renderCell(item, column.key)}
                </div>
              ))}
            </SwipeableSetRow>
          ))}
        </div>
      </div>
      {isMutable && (
        <Button
          size="sm"
          variant="secondary"
          className="text-foreground"
          fullWidth
          onPress={() => {
            zap();
            addSet({ id: activeWorkout!._id, exerciseIndex });
          }}
        >
          <Plus size={16} /> Add Set
        </Button>
      )}
    </>
  );
}
