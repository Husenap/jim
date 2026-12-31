import { api } from "@/convex/_generated/api";
import { expandSickLeaveDays } from "@/utils/dates";
import { useQueryWithStatus } from "@/utils/use-query-with-status";
import { DateTime } from "luxon";
import { useMemo } from "react";
import _ from "underscore";

export function useCalendar() {
  const {
    data: dates,
    isPending: isPendingDates,
    isSuccess: isSuccessDates,
  } = useQueryWithStatus(api.measurements.dates);
  const {
    data: sickLeaves,
    isPending: isPendingSickLeaves,
    isSuccess: isSuccessSickLeaves,
  } = useQueryWithStatus(api.sickLeaves.get);

  const calendarData = useMemo(
    () =>
      _(dates).map(
        (millis) =>
          DateTime.fromMillis(millis).startOf("day") as DateTime<true>,
      ),
    [dates],
  );

  const daysWorkedOut = useMemo(
    () => new Set(calendarData.map((date) => date.toISODate())),
    [calendarData],
  );

  const sickData = useMemo(
    () =>
      _.chain(sickLeaves)
        .map((s) => expandSickLeaveDays(s.startTime, s.endTime))
        .flatten()
        .value(),
    [sickLeaves],
  );

  const daysSick = useMemo(
    () => new Set(sickData.map((s) => s.toISODate())),
    [sickData],
  );

  const context = useMemo(
    () => ({
      isPending: isPendingDates || isPendingSickLeaves,
      isSuccess: isSuccessDates && isSuccessSickLeaves,
      dates: dates ?? [],
      calendarData,
      daysWorkedOut,
      sickLeaves: sickLeaves ?? [],
      sickData,
      daysSick,
    }),
    [
      isPendingDates,
      isPendingSickLeaves,
      isSuccessDates,
      isSuccessSickLeaves,
      dates,
      sickLeaves,
      calendarData,
      daysWorkedOut,
      daysSick,
      sickData,
    ],
  );

  return context;
}

export type UseCalendarReturn = ReturnType<typeof useCalendar>;
