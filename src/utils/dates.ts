import { DateTime, Interval } from "luxon";

/**
 * Expand a sick-leave range into one local `startOf("day")` DateTime per
 * day. Sick leaves are stored as UTC-midnight epoch values with an
 * end-inclusive range, so expansion happens in UTC (adding a day to the
 * end, then splitting by days); each UTC ISO date is then re-parsed as
 * a local date. Expanding in the local zone instead would shift a
 * UTC-midnight range to the previous local day west of UTC.
 */
export function expandSickLeaveDays(
  startTime: number,
  endTime: number,
): DateTime<true>[] {
  const interval = Interval.fromDateTimes(
    DateTime.fromMillis(startTime, { zone: "utc" }),
    DateTime.fromMillis(endTime, { zone: "utc" }).plus({ days: 1 }),
  );
  return interval
    .splitBy({ days: 1 })
    .map((day) => DateTime.fromISO(day.start!.toISODate()) as DateTime<true>);
}
