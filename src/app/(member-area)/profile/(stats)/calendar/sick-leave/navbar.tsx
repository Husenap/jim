"use client";

import BackButton from "@/components/back-button";
import { useCalendarContext } from "@/components/calendar/calendar-context";
import { api } from "@/convex/_generated/api";
import {
  Button,
  Modal,
  RangeCalendar,
  toast,
  useOverlayState,
} from "@heroui/react";
import { fromAbsolute } from "@internationalized/date";
import type { DateValue } from "@react-types/datepicker";
import { useMutation } from "convex/react";
import { ClipboardPlus, X } from "lucide-react";
import { DateTime } from "luxon";
import { useState } from "react";

export default function Navbar() {
  const disclosure = useOverlayState();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [value, setValue] = useState<{
    start: DateValue;
    end: DateValue;
  } | null>(null);
  const create = useMutation(api.sickLeaves.create);
  const { dates } = useCalendarContext();

  // Capture "now" once on mount; the picker bounds are only used when the
  // modal is opened, and a per-render Date.now() is impure during render.
  const [now] = useState(() => Date.now());

  const firstDate = Math.min(...dates, now);
  const lastDate = now;

  return (
    <div className="-mx-2 flex flex-col">
      <div className="grid grid-cols-3 items-center px-2 py-3">
        <div>
          <BackButton />
        </div>

        <div className="text-center">Sick Leave</div>

        <div className="flex justify-end">
          <Button
            variant="secondary"
            className="secondary-button"
            onPress={disclosure.open}
          >
            <ClipboardPlus />
            Log
          </Button>
          <Modal state={disclosure}>
            <Modal.Backdrop isDismissable={!isSubmitting}>
              <Modal.Container placement="center">
                <Modal.Dialog>
                  <Modal.CloseTrigger
                    aria-label="Close dialog"
                    isDisabled={isSubmitting}
                  >
                    {/* size prop is dead: CloseButton CSS forces svg to
                        size-4 (16px), matching the v2 bare X. */}
                    <X />
                  </Modal.CloseTrigger>
                  <Modal.Header>
                    <Modal.Heading>Add a new sick leave entry</Modal.Heading>
                  </Modal.Header>
                  {/* v3 Modal.Body is not a flex container, so make it
                      one: the button then stretches full-width below
                      the calendar with gap spacing. */}
                  <Modal.Body className="flex flex-col gap-4">
                    <div className="sick-leave-calendar flex justify-center">
                      <RangeCalendar
                        aria-label="Sick leave range"
                        firstDayOfWeek="mon"
                        // Open on today, not on minValue (the earliest
                        // measurement date, which can be years back).
                        defaultFocusedValue={fromAbsolute(now, "utc")}
                        value={value}
                        onChange={(v) => setValue(v)}
                        minValue={fromAbsolute(firstDate, "utc")}
                        maxValue={fromAbsolute(lastDate, "utc")}
                      >
                        <RangeCalendar.Header>
                          <RangeCalendar.YearPickerTrigger>
                            <RangeCalendar.YearPickerTriggerHeading />
                            <RangeCalendar.YearPickerTriggerIndicator />
                          </RangeCalendar.YearPickerTrigger>
                          <RangeCalendar.NavButton slot="previous" />
                          <RangeCalendar.NavButton slot="next" />
                        </RangeCalendar.Header>
                        <RangeCalendar.Grid>
                          <RangeCalendar.GridHeader>
                            {(day) => (
                              <RangeCalendar.HeaderCell>
                                {day}
                              </RangeCalendar.HeaderCell>
                            )}
                          </RangeCalendar.GridHeader>
                          <RangeCalendar.GridBody>
                            {(date) => <RangeCalendar.Cell date={date} />}
                          </RangeCalendar.GridBody>
                        </RangeCalendar.Grid>
                        <RangeCalendar.YearPickerGrid>
                          <RangeCalendar.YearPickerGridBody>
                            {({ year }) => (
                              <RangeCalendar.YearPickerCell year={year} />
                            )}
                          </RangeCalendar.YearPickerGridBody>
                        </RangeCalendar.YearPickerGrid>
                      </RangeCalendar>
                    </div>
                    <Button
                      variant="secondary"
                      className="secondary-button w-full"
                      isDisabled={!value || isSubmitting}
                      isPending={isSubmitting}
                      onPress={async () => {
                        if (!value || isSubmitting) return;
                        setIsSubmitting(true);
                        try {
                          await create({
                            startTime: DateTime.utc(
                              value.start.year,
                              value.start.month,
                              value.start.day,
                            ).toMillis(),
                            endTime: DateTime.utc(
                              value.end.year,
                              value.end.month,
                              value.end.day,
                            ).toMillis(),
                          });
                          disclosure.close();
                          setValue(null);
                        } catch {
                          toast.danger("Failed to register sick leave");
                        } finally {
                          setIsSubmitting(false);
                        }
                      }}
                    >
                      Register sick leave
                    </Button>
                  </Modal.Body>
                </Modal.Dialog>
              </Modal.Container>
            </Modal.Backdrop>
          </Modal>
        </div>
      </div>
    </div>
  );
}
