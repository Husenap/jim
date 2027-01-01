import { useActiveWorkoutContext } from "@/components/active-workout/active-workout-context";
import BackButton from "@/components/back-button";
import ConfirmationDialog from "@/components/confirmation-dialog";
import DrawerPageContainer from "@/components/drawer-page-container";
import TextareaWithMentions from "@/components/input/textarea-with-mentions";
import { TypographyH4 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { humanReadableDuration } from "@/utils/time-diff";
import { useMounted } from "@/utils/use-mounted";
import {
  Button,
  Calendar,
  DateField,
  DatePicker,
  Drawer,
  FieldError,
  I18nProvider,
  Input,
  Label,
  ProgressBar,
  Separator,
  TextField,
  TimeField,
  toast,
  useOverlayState,
} from "@heroui/react";
import {
  fromAbsolute,
  getLocalTimeZone,
  toLocalTimeZone,
  type Time,
} from "@internationalized/date";
import type { DateValue } from "@react-types/datepicker";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

// Earliest selectable workout start, mirroring the DatePicker minValue.
const EARLIEST_START_TIME = Date.UTC(2020, 0, 1);

// Zoned values carry their own instant (toDate() takes no zone);
// zone-less values must be interpreted in the local zone — never
// pass "" (an invalid zone id that throws).
function dateValueToMs(value: DateValue): number {
  const timeZone = (value as { timeZone?: string }).timeZone;
  if (timeZone) return (value as { toDate(): Date }).toDate().getTime();
  return value.toDate(getLocalTimeZone()).getTime();
}

// Clamp only once the user has finished editing (on blur): clamping in
// onChange rewrote the controlled value on every keystroke, so typing a
// year such as 2026 snapped to 2020 as soon as a partial year ("2",
// "20", "202") fell below the floor. Values already inside
// [EARLIEST_START_TIME, now] are returned untouched.
function clampStartTimeValue(
  value: DateValue | null,
  now: number,
): DateValue | null {
  if (!value) return null;
  const ms = dateValueToMs(value);
  if (ms >= EARLIEST_START_TIME && ms <= now) return value;
  return fromAbsolute(
    Math.max(Math.min(ms, now), EARLIEST_START_TIME),
    // Preserve the value's zone: the initial value is in the local zone,
    // and re-wrapping as "utc" flipped zones on the first edit, shifting
    // the displayed day by one whenever the time was near midnight.
    // ZonedDateTime carries its zone as `timeZone`; fall back to the
    // local zone (never "utc") for a value missing `timeZone`.
    (value as { timeZone?: string }).timeZone ?? getLocalTimeZone(),
  );
}

export default function Navbar() {
  const { activeWorkout, isOwner, loadError } = useActiveWorkoutContext();

  return (
    <>
      <div className="grid grid-cols-4 items-center py-3">
        <BackButton />
        {activeWorkout && (
          <>
            <span className="col-span-2 text-center">
              {isOwner === undefined
                ? "Workout"
                : isOwner
                  ? "Log Workout"
                  : "Spectate Workout"}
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
  const mounted = useMounted();

  useEffect(() => {
    if (disableAnimation) {
      return;
    }
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(interval);
    };
  }, [disableAnimation]);

  // Pre-mount, render a deterministic "0s" so the server and the first
  // client render agree; `now` ticks only after hydration.
  const timeString = humanReadableDuration({
    startTime: startTime ?? activeWorkout?._creationTime,
    endTime:
      endTime ?? (mounted ? now : (startTime ?? activeWorkout?._creationTime)),
  });

  return (
    <div className="flex flex-row items-center py-3">
      <div className="grid w-full grid-cols-3 text-center">
        <div className="flex flex-col">
          <TypographyH4>Duration</TypographyH4>
          <span className="text-accent text-nowrap">{timeString}</span>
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
        <ProgressBar
          aria-label="Sets completed"
          size="sm"
          value={finishedSets}
          minValue={0}
          maxValue={totalSets}
        >
          <ProgressBar.Track className="rounded-none">
            <ProgressBar.Fill className="rounded-none" />
          </ProgressBar.Track>
        </ProgressBar>
        <WorkoutDetails />
      </div>
    </>
  );
}

function FinishButton() {
  const { totalSets, finishedSets } = useActiveWorkoutContext();
  const disclosure = useOverlayState();

  return (
    <>
      <div className="text-right">
        <Button
          onPress={disclosure.open}
          variant="primary"
          isDisabled={totalSets !== finishedSets}
        >
          Finish
        </Button>
      </div>

      <Drawer state={disclosure}>
        <Drawer.Backdrop>
          <Drawer.Content placement="right">
            <Drawer.Dialog className="h-full w-full max-w-none p-0">
              <WorkoutForm onClose={disclosure.close} />
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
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

  const [timeDuration, setTimeDuration] = useState<Time | null>(null);

  // Ticks every second so the memos below and the Save guards track
  // real time while the drawer stays open instead of freezing on a
  // mount-time snapshot (which hard-blocked valid edits after waiting).
  // State is set only from the interval callback, never synchronously
  // in an effect.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(interval);
    };
  }, []);

  const createWorkout = useMutation(api.workouts.create);

  const finalStartTime = useMemo(() => {
    if (startTime) {
      return dateValueToMs(startTime);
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

  // Mirror the workouts.create guards so a cleared title or a
  // 0:00:00 duration disables Save with feedback instead of throwing
  // silently in the mutation (which left this drawer open).
  const isTitleInvalid = title.trim() === "";
  const isDurationInvalid = finalEndTime <= finalStartTime;
  const isStartTimeInvalid =
    finalStartTime < EARLIEST_START_TIME || finalStartTime > now;
  const isEndTimeInvalid = finalEndTime > now;
  const isSaveDisabled =
    isTitleInvalid ||
    isDurationInvalid ||
    isStartTimeInvalid ||
    isEndTimeInvalid;

  const [isSaving, setIsSaving] = useState(false);
  const onSave = useCallback(async () => {
    if (activeWorkout && !isSaveDisabled && !isSaving) {
      setIsSaving(true);
      try {
        await createWorkout({
          activeWorkoutId: activeWorkout._id,
          title,
          description,
          startTime: finalStartTime,
          endTime: finalEndTime,
        });
        replace("/profile");
      } catch {
        toast.danger("Failed to save workout");
        setIsSaving(false);
      }
    }
  }, [
    activeWorkout,
    title,
    description,
    finalStartTime,
    finalEndTime,
    isSaveDisabled,
    isSaving,
    createWorkout,
    replace,
  ]);

  const removeDisclosure = useOverlayState();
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
                <Button
                  variant="primary"
                  isDisabled={isSaveDisabled || isSaving}
                  onPress={onSave}
                >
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
        <Separator />
        <TextField name="title" isInvalid={isTitleInvalid}>
          <Label>Title</Label>
          <Input
            variant="secondary"
            placeholder="Workout Title…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          {isTitleInvalid && <FieldError>Workout title is required</FieldError>}
        </TextField>
        <TextareaWithMentions
          label="Description"
          name="description"
          placeholder="How was your workout? Describe your workout here…"
          value={description}
          onValueChange={setDescription}
          minRows={2}
        />
        {/* en-GB: React Aria defaults to en-US, which renders day/month swapped. */}
        <I18nProvider locale="en-GB">
          <DatePicker
            hourCycle={24}
            value={startTime}
            onChange={(v) => setStartTime(v)}
            onBlur={() =>
              setStartTime((prev) => clampStartTimeValue(prev, now))
            }
            granularity="second"
            minValue={fromAbsolute(EARLIEST_START_TIME, getLocalTimeZone())}
            maxValue={fromAbsolute(now, getLocalTimeZone())}
          >
            <Label>When workout started</Label>
            <DateField.Group variant="secondary">
              <DateField.Input>
                {(segment) => <DateField.Segment segment={segment} />}
              </DateField.Input>
              <DateField.Suffix>
                <DatePicker.Trigger>
                  <DatePicker.TriggerIndicator />
                </DatePicker.Trigger>
              </DateField.Suffix>
            </DateField.Group>
            <DatePicker.Popover>
              <Calendar aria-label="Choose date">
                <Calendar.Header>
                  <Calendar.YearPickerTrigger>
                    <Calendar.YearPickerTriggerHeading />
                    <Calendar.YearPickerTriggerIndicator />
                  </Calendar.YearPickerTrigger>
                  <Calendar.NavButton slot="previous" />
                  <Calendar.NavButton slot="next" />
                </Calendar.Header>
                <Calendar.Grid>
                  <Calendar.GridHeader>
                    {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
                  </Calendar.GridHeader>
                  <Calendar.GridBody>
                    {(date) => <Calendar.Cell date={date} />}
                  </Calendar.GridBody>
                </Calendar.Grid>
                <Calendar.YearPickerGrid>
                  <Calendar.YearPickerGridBody>
                    {({ year }) => <Calendar.YearPickerCell year={year} />}
                  </Calendar.YearPickerGridBody>
                </Calendar.YearPickerGrid>
              </Calendar>
            </DatePicker.Popover>
          </DatePicker>
        </I18nProvider>
        {isStartTimeInvalid && (
          <p aria-live="polite" role="status" className="text-danger text-sm">
            Start date must be between 2020-01-01 and now
          </p>
        )}
        <TimeField
          hourCycle={24}
          value={timeDuration}
          onChange={(v) => setTimeDuration(v as Time | null)}
          granularity="second"
        >
          <Label>Workout duration</Label>
          <TimeField.Group variant="secondary">
            <TimeField.Input>
              {(segment) => <TimeField.Segment segment={segment} />}
            </TimeField.Input>
          </TimeField.Group>
        </TimeField>
        {isDurationInvalid && (
          <p aria-live="polite" role="status" className="text-danger text-sm">
            Duration must be greater than zero
          </p>
        )}
        {isEndTimeInvalid && (
          <p aria-live="polite" role="status" className="text-danger text-sm">
            End date must not be in the future
          </p>
        )}
        <Button
          variant="ghost"
          className="text-danger self-center"
          onPress={removeDisclosure.open}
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
