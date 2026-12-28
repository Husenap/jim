import { useActiveWorkoutContext } from "@/components/active-workout/active-workout-context";
import BackButton from "@/components/back-button";
import ConfirmationDialog from "@/components/confirmation-dialog";
import DrawerPageContainer from "@/components/drawer-page-container";
import TextareaWithMentions from "@/components/input/textarea-with-mentions";
import { TypographyH4 } from "@/components/typography";
import { api } from "@/convex/_generated/api";
import { humanReadableDuration } from "@/utils/time-diff";
import {
  Button,
  Calendar,
  DateField,
  DatePicker,
  Drawer,
  Input,
  Label,
  ProgressBar,
  Separator,
  TextField,
  TimeField,
  useOverlayState,
} from "@heroui/react";
import {
  fromAbsolute,
  getLocalTimeZone,
  parseDateTime,
  toLocalTimeZone,
  type Time,
} from "@internationalized/date";
import type { DateValue } from "@react-types/datepicker";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
} from "react";

// HeroUI v3 bundles @internationalized/date 3.12 while the app pins 3.10;
// the runtime date/time values are interchangeable, only the nominal types
// differ, so cast between them at the picker boundary.
type DatePickerValue = ComponentProps<typeof DatePicker>["value"];
type TimeFieldValue = ComponentProps<typeof TimeField>["value"];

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
                <Button variant="primary" onPress={onSave}>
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
        <TextField name="title">
          <Label>Title</Label>
          <Input
            variant="secondary"
            placeholder="Workout Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </TextField>
        <TextareaWithMentions
          label="Description"
          name="description"
          placeholder="How was your workout? Describe your workout here..."
          value={description}
          onValueChange={setDescription}
          minRows={2}
        />
        <DatePicker
          hourCycle={24}
          value={startTime as unknown as DatePickerValue}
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
          minValue={parseDateTime("2020-01-01") as unknown as DatePickerValue}
          maxValue={fromAbsolute(now, "utc") as unknown as DatePickerValue}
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
        <TimeField
          hourCycle={24}
          value={timeDuration as unknown as TimeFieldValue}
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
        <Button
          variant="ghost"
          className="text-danger"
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
