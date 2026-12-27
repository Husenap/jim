# Dates, zones & charts

On-demand reference. Read before editing stats/calendar/measures pages,
`chart-wrapper.tsx`, or anything using Luxon / `@internationalized/date`.

## Dates & zones

- Convex stores epoch-ms `v.number()` (`startTime`/`endTime`). Luxon does
  calendar/statistics computation (zones are inconsistent — `local` vs `utc`);
  `@internationalized/date` is only for HeroUI `DatePicker`/`TimeInput`/
  `RangeCalendar`. Relative durations live in `src/utils/time-diff.ts`.
  Sick leave is the trap: stored/displayed in UTC (`DateTime.utc`, `zone: "utc"`,
  `fromAbsolute(..., "utc")`) but `useCalendar` converts back with zone-less
  `DateTime.fromMillis` and expands `end.plus({ days: 1 })` (end-inclusive), so a
  UTC-midnight range renders as the previous local day west of UTC in the calendar
  views. Statistics uses a strict `> startOf("day").minus({ weeks: 1 })` window —
  a calendar-day boundary, not a rolling 168h window — and `month`/`year` bounds
  derive from workout data only, so sick-only months/years are dropped there but
  kept in `multi-year`. `activeWorkouts` has no time fields (it relies on
  `_creationTime`), and `workouts.endTime` is effectively dead downstream: no
  `measurements.*` query reads it and no view displays it (midnight-crossing
  workouts bucket on start day). The finish form initializes the start picker
  as a local `ZonedDateTime` and `onChange` re-wraps values preserving
  `v.timeZone`, so segment edits keep the wall time (an earlier UTC re-wrap
  shifted the displayed day by one near midnight).

## Charts

- `@nivo/*` `Responsive*` charts only, always inside `ChartWrapper`'s
  render-prop `(theme, nivoTheme, colors) => …` with a fixed `h-64 w-full` wrapper.
  `year`/`multi-year` spread `{...theme.timeRange}` _last_, overriding explicit props;
  `measures`/`statistics` discard `theme` and never spread it. Statistics `require()`s
  all 20 muscle PNGs inside the component body on every render; `lower back` is
  double-counted (both `core` and `back` groups), and the distribution denominator
  goes `NaN` on an empty result.
