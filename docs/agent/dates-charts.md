# Dates, zones & charts

On-demand reference. Read before editing stats/calendar/measures pages,
`chart-wrapper.tsx`, or anything using Luxon / `@internationalized/date`.

## Dates & zones

- Convex stores epoch-ms `v.number()` (`startTime`/`endTime`). Luxon does
  calendar/statistics computation (zones are inconsistent — `local` vs `utc`);
  `@internationalized/date` is only for HeroUI `DatePicker`/`TimeInput`/
  `RangeCalendar`. Relative durations live in `src/utils/time-diff.ts`.
  Sick leave is stored/displayed in UTC (`DateTime.utc`, `zone: "utc"`,
  `fromAbsolute(..., "utc")`) with an end-inclusive range. `useCalendar`
  expands ranges via `expandSickLeaveDays` (`src/utils/dates.ts`): expansion
  happens in UTC (`end.plus({ days: 1 })`, split by days), then each UTC ISO
  date is re-parsed as a local `startOf("day")` — expanding in the local zone
  instead would shift a UTC-midnight range to the previous local day west of
  UTC. Statistics uses a strict `> startOf("day").minus({ weeks: 1 })` window —
  a calendar-day boundary, not a rolling 168h window — and `month`/`year`
  bounds derive from the union of workout days and sick days, so sick-only
  months/years are kept there as in `multi-year`. `activeWorkouts` has no time fields (it relies on
  `_creationTime`). `workouts.endTime` is unread by any `measurements.*` query
  and midnight-crossing workouts bucket on start day, but it is not display-dead:
  `workout-stats.tsx` derives a "Time" duration from `startTime`/`endTime` and
  the live finish form computes it. `endTime` is the canonical end of a finished
  workout, stored (and validated) by `workouts.create` precisely so a future
  edit of an old workout can recompute it from start + duration instead of
  relying on `_creationTime` (insertion time, wrong for backdated finishes) —
  do not derive finished-workout durations from `_creationTime`; the only
  legitimate `_creationTime` uses are live/pre-mount fallbacks (ticking clock,
  initial picker value). The finish form initializes the start picker
  as a local `ZonedDateTime` and `onChange` re-wraps values preserving
  `v.timeZone`, so segment edits keep the wall time (an earlier UTC re-wrap
  shifted the displayed day by one near midnight).

## Charts

- `@nivo/*` `Responsive*` charts only, always inside `ChartWrapper`'s
  render-prop `(theme, nivoTheme, colors) => …`; `ChartWrapper` itself is a bare
  fragment, so sizing is per-caller (`aspect-square`, `aspect-[6/1]`, or
  `h-64 w-full`).
  `year`/`multi-year` spread `{...theme.timeRange}` _first_ (only
  `dayBorderColor`/`emptyColor`, keys no explicit prop uses), before
  `theme={nivoTheme}` and the explicit props; `measures`/`statistics`
  discard `theme` and never spread it. Statistics uses top-level static
  imports for the 20 muscle PNGs plus `muscles_background.png`; `core`
  counts only `abdominals` (`lower back` is in `back` only), and the
  distribution denominator is guarded (`Math.max(1, Math.min(maxSets ?? 0, 10))`)
  so an empty result yields ratios of 0, not `NaN`.
