import { useActiveWorkoutContext } from "@/components/active-workout/active-workout-context";
import BackButton from "@/components/back-button";
import ConfirmationDialog from "@/components/confirmation-dialog";
import DrawerPageContainer from "@/components/drawer-page-container";
import TextareaWithMentions from "@/components/input/textarea-with-mentions";
import { TypographyH4 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { humanReadableDuration } from "@/utils/time-diff";
import type { TimeInputValue } from "@heroui/react";
import {
  Button,
  DatePicker,
  Divider,
  Drawer,
  DrawerContent,
  Input,
  Progress,
  TimeInput,
  useDisclosure,
} from "@heroui/react";
import {
  fromAbsolute,
  getLocalTimeZone,
  parseDateTime,
  toLocalTimeZone,
} from "@internationalized/date";
import type { DateValue } from "@react-types/datepicker";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

export default function Navbar() {
  const { activeWorkout, isOwner, loadError } = useActiveWorkoutContext();

  return (
    <>
      <div className="grid grid-cols-4 items-center py-3">
        <BackButton />
        {activeWorkout && (
          <>
            <span className="col-span-2 text-center">
              {isOwner ? "Log Workout" : "Spectate Workout"}
            </span>
            {isOwner && <FinishButton />}
          </>
        )}
      </div>
      {/* Hide the ticking details behind the load-error modal. */}
      {!loadError && <WorkoutDetailsNavbarSection />}
    </>
  );
}

function WorkoutDetails({
  disableAnimation,
  startTime,
  endTime,
}: {
  disableAnimation?: boolean;
  startTime?: number;
  endTime?: number;
}) {
  const { activeWorkout, volume, finishedSets, totalSets } =
    useActiveWorkoutContext();

  // Tick only from the interval; derive the displayed duration during
  // render from `now` so the effect never sets state synchronously.
  // `endTime` (used by the finish form) takes precedence and never ticks.
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (disableAnimation) {
      return;
    }
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(interval);
    };
  }, [disableAnimation]);

  const timeString = humanReadableDuration({
    startTime: startTime ?? activeWorkout?._creationTime,
    endTime: endTime ?? now,
  });

  return (
    <div className="flex flex-row items-center py-3">
      <div className="grid w-full grid-cols-3 text-center">
        <div className="flex flex-col">
          <TypographyH4>Duration</TypographyH4>
          <span className="text-primary text-nowrap">{timeString}</span>
        </div>
        <div className="flex flex-col">
          <TypographyH4>Volume</TypographyH4>
          <span className="text-nowrap">{volume} kg</span>
        </div>
        <div className="flex flex-col">
          <TypographyH4>Sets</TypographyH4>
          <span className="text-nowrap">
            {finishedSets}/{totalSets}
          </span>
        </div>
      </div>
    </div>
  );
}

function WorkoutDetailsNavbarSection() {
  const { finishedSets, totalSets } = useActiveWorkoutContext();

  return (
    <>
      <div className="-mx-2">
        <Progress
          aria-label="Sets completed"
          size="sm"
          radius="none"
          value={finishedSets}
          minValue={0}
          maxValue={totalSets}
        />
        <WorkoutDetails />
      </div>
    </>
  );
}

function FinishButton() {
  const { totalSets, finishedSets } = useActiveWorkoutContext();
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  return (
    <>
      <div className="text-right">
        <Button
          onPress={onOpen}
          color="primary"
          isDisabled={totalSets !== finishedSets}
        >
          Finish
        </Button>
      </div>

      <Drawer
        placement="right"
        hideCloseButton
        size="full"
        onOpenChange={onOpenChange}
        isOpen={isOpen}
      >
        <DrawerContent>
          {(onClose) => <WorkoutForm onClose={onClose} />}
        </DrawerContent>
      </Drawer>
    </>
  );
}

function WorkoutForm({ onClose }: { onClose: () => void }) {
  const { replace } = useRouter();
  const { activeWorkout } = useActiveWorkoutContext();

  const [title, setTitle] = useState(activeWorkout?.title ?? "Workout");
  const [description, setDescription] = useState("");

  const [startTime, setStartTime] = useState<DateValue | null>(() =>
    toLocalTimeZone(
      fromAbsolute(activeWorkout?._creationTime ?? Date.now(), "utc"),
    ),
  );

  const [timeDuration, setTimeDuration] = useState<TimeInputValue | null>(null);

  // Snapshot of "now" captured on mount. The memos below were already
  // cached by their dependencies, so Date.now() inside them only ran when
  // those dependencies changed; using this snapshot preserves that.
  const [now] = useState(() => Date.now());

  const createWorkout = useMutation(api.workouts.create);

  const finalStartTime = useMemo(() => {
    if (startTime) {
      return startTime.toDate("").getTime();
    }
    return activeWorkout?._creationTime ?? now;
  }, [startTime, activeWorkout, now]);

  const finalEndTime = useMemo(() => {
    if (timeDuration) {
      return (
        finalStartTime +
        ((timeDuration.hour * 60 + timeDuration.minute) * 60 +
          timeDuration.second) *
          1000
      );
    }
    if (startTime && activeWorkout) {
      return finalStartTime + (now - activeWorkout._creationTime);
    }
    return now;
  }, [finalStartTime, timeDuration, startTime, activeWorkout, now]);

  const onSave = useCallback(async () => {
    if (activeWorkout) {
      await createWorkout({
        activeWorkoutId: activeWorkout._id,
        title,
        description,
        startTime: finalStartTime,
        endTime: finalEndTime,
      });
      replace("/profile");
    }
  }, [
    activeWorkout,
    title,
    description,
    finalStartTime,
    finalEndTime,
    createWorkout,
    replace,
  ]);

  const removeDisclosure = useDisclosure();
  const removeActiveWorkout = useMutation(api.activeWorkouts.remove);

  return (
    <>
      <DrawerPageContainer
        topNavbar={
          <>
            <div className="grid grid-cols-4 items-center py-3">
              <BackButton onPress={onClose} />
              <span className="col-span-2 text-center">Save Workout</span>
              <div className="text-right">
                <Button color="primary" onPress={onSave}>
                  Save
                </Button>
              </div>
            </div>
          </>
        }
      >
        <WorkoutDetails
          disableAnimation
          startTime={finalStartTime}
          endTime={finalEndTime}
        />
        <Divider />
        <Input
          label="Title"
          labelPlacement="outside"
          name="title"
          placeholder="Workout Title"
          value={title}
          onValueChange={setTitle}
          isClearable
        />
        <TextareaWithMentions
          label="Description"
          labelPlacement="outside"
          name="description"
          placeholder="How was your workout? Describe your workout here..."
          type="text"
          value={description}
          onValueChange={setDescription}
          minRows={2}
        />
        <DatePicker
          label="When workout started"
          labelPlacement="outside"
          hourCycle={24}
          value={startTime}
          onChange={(v) =>
            setStartTime(
              fromAbsolute(
                Math.max(
                  Math.min(v?.toDate("").getTime() ?? Date.now(), Date.now()),
                  new Date("2020-01-01").getTime(),
                ),
                // Preserve the value's zone: the initial value is in the
                // local zone, and re-wrapping as "utc" flipped zones on
                // the first edit, shifting the displayed day by one
                // whenever the time was near midnight. ZonedDateTime
                // carries its zone as `timeZone`; fall back to the
                // local zone (never "utc") for zone-less values. In
                // practice unreachable when seeded with a ZonedDateTime
                // (the initial value above) — kept as a defensive
                // guard only.
                (v as { timeZone?: string } | undefined)?.timeZone ??
                  getLocalTimeZone(),
              ),
            )
          }
          granularity="second"
          minValue={parseDateTime("2020-01-01")}
          maxValue={fromAbsolute(now, "utc")}
        />
        <TimeInput
          label="Workout duration"
          labelPlacement="outside"
          hourCycle={24}
          value={timeDuration}
          onChange={setTimeDuration}
          granularity="second"
        />
        <Button
          variant="light"
          color="danger"
          onPress={removeDisclosure.onOpen}
        >
          Discard Workout
        </Button>
        <ConfirmationDialog
          disclosure={removeDisclosure}
          titleText="Are you sure you want to discard this workout?"
          confirmText="Discard Workout"
          onConfirm={removeActiveWorkout}
        />
      </DrawerPageContainer>
    </>
  );
}
