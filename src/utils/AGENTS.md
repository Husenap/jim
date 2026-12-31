# Shared utils — agent notes

Loads automatically on the first read or directory listing in `src/utils/`.
`src/utils/workout/` is shared by both the frontend and Convex — the shared
boundary traps below apply on both sides. Dates, zones, and statistics windows
are covered by `docs/agent/dates-charts.md`.

- `src/utils/workout/sets.ts` (`updateSetData`) mutates its array in place and is
  imported by both the frontend hook and the Convex `activeWorkouts.updateSet` —
  shared mutation logic across the boundary. `countSets` counts _all_ sets by
  default (only `calculateVolume` filters to `done` sets); `calculateVolume` gives
  `bw = 0` when `bodyweight` is `undefined`, so `bodyweight reps`/`assisted
bodyweight` sets contribute 0 while `weighted bodyweight` still counts the
  added weight.
  In `updateSetData`, a defined-but-non-finite `reps`/`weight` is dropped from
  the patch, preserving the stored value; a `null` `reps`/`weight` explicitly
  clears the stored field (and wins over the `done` backfill); an omitted
  value leaves it unchanged. `setIndex` must be an integer in range or it
  throws. Only `done === true` backfills missing values from
  `sets[setIndex - 1]` of the current exercise (default `0`). The live UI's previous-column click is a
  separate copy: it sends `previousSets` (the previous workout's sets from
  `pastExerciseSets` via `activeWorkouts.exercises`) with no `done` flag.
  `GetSupersetColor` wraps any integer (including negatives) modulo 5 into
  `superset-0..4` and never returns `undefined`; superset membership checks
  must still be `!== undefined` (0 is valid).
- Relative durations live in `src/utils/time-diff.ts`.
- `use-query-with-status.ts` is a React hook factory (`makeUseQueryWithStatus`),
  not a plain utility — see `src/components/AGENTS.md` for the fetching idiom.
- `src/utils/auth.ts` (`getAuthToken`, requesting a `convex` token template)
  is dead code with no importers — auth actually flows through
  `ConvexProviderWithClerk`, which configures no such template. Don't build
  new patterns on it.
