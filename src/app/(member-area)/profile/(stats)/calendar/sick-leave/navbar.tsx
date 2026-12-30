"use client";

import BackButton from "@/components/back-button";
import { useCalendarContext } from "@/components/calendar/calendar-context";
import { api } from "@/convex/_generated/api";
import { Button, Modal, RangeCalendar, useOverlayState } from "@heroui/react";
import { fromAbsolute } from "@internationalized/date";
import type { DateValue } from "@react-types/datepicker";
import { useMutation } from "convex/react";
import { ClipboardPlus, X } from "lucide-react";
import { DateTime } from "luxon";
import { useState, type ComponentProps } from "react";

// HeroUI v3 bundles @internationalized/date 3.12 while the app pins 3.10;
// the runtime date values are interchangeable, only the nominal types
// differ, so cast between them at the RangeCalendar boundary.
type RangeCalendarValue = ComponentProps<typeof RangeCalendar>["value"];
type RangeCalendarDate = ComponentProps<typeof RangeCalendar>["minValue"];

export default function Navbar() {
  const disclosure = useOverlayState();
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
            className="secondary-button text-foreground"
            onPress={disclosure.open}
          >
            <ClipboardPlus />
            Log
          </Button>
          <Modal state={disclosure}>
            <Modal.Backdrop>
              <Modal.Container placement="center">
                <Modal.Dialog>
                  <Modal.CloseTrigger aria-label="Close dialog">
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
                        defaultFocusedValue={
                          fromAbsolute(
                            now,
                            "utc",
                          ) as unknown as RangeCalendarDate
                        }
                        value={value as unknown as RangeCalendarValue}
                        onChange={(v) =>
                          setValue(
                            v as unknown as {
                              start: DateValue;
                              end: DateValue;
                            },
                          )
                        }
                        minValue={
                          fromAbsolute(
                            firstDate,
                            "utc",
                          ) as unknown as RangeCalendarDate
                        }
                        maxValue={
                          fromAbsolute(
                            lastDate,
                            "utc",
                          ) as unknown as RangeCalendarDate
                        }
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
                      className="secondary-button text-foreground w-full"
                      isDisabled={!value}
                      onPress={async () => {
                        if (!value) return;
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
