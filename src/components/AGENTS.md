# Components — agent notes

Loads automatically on the first read or directory listing in `src/components/`.
Charts are covered by `docs/agent/dates-charts.md` (`chart-wrapper.tsx`, `theme.ts`);
dates and zones likewise. Superset cleanup is the shared pure helper
`cleanupSupersetAfterRemoval` in `src/utils/workout/superset.ts` — the
routine-menu delete and the optimistic `removeExercise` delegate to it, as
does the server (see `src/convex/AGENTS.md`).

## Data fetching & mutations

- Almost everything is a client component: no Server Actions, no `fetch()`, no RSC
  data fetching — all data comes from Convex hooks.
- Data fetching: pages/components prefer `useQueryWithStatus`
  (`src/utils/use-query-with-status.ts`, `makeUseQueryWithStatus(useQueries)`)
  with the idiom `{isPending && <FullscreenSpinner/>}` + `{isSuccess && …}`.
  Plain `useQuery` appears only inside feature hooks (and `home/search/page-client.tsx`);
  hooks are called unconditionally with possibly-`undefined` args — don't guard them.
  Most context hooks use raw `useQuery`, so consumers must distinguish
  `undefined` (loading) from `null` (not found) themselves — only
  `live.tsx` and `post-details.tsx` do (the hooks behind them read via
  `useQuery_experimental` instead; see below). `isOwner`/`isSpectate` and
  `isVisitor` are tri-state (`boolean | undefined`): `undefined` while
  `users.current` or the profile/workout is unresolved, so a pending
  `users.current` no longer renders `live.tsx` read-only (it shows a
  `FullscreenSpinner` until ownership resolves); the server still throws
  on non-owners. `live.tsx` shows a
  `FullscreenSpinner` while `activeWorkout` is `undefined` (loading) and a
  "Workout is finished!" modal when it is `null`. `isError` is handled
  explicitly in `edit-routine/[routineId]/page-client.tsx` and via
  `loadError` flags in `live.tsx` (`use-active-workout.ts`) and
  `post-details.tsx` (`use-post.ts`); most other consumers render blank
  on error.
  Exception: `use-active-workout.ts` reads `activeWorkouts.get`/`exercises`
  via `useQuery_experimental` (`throwOnError: false`) and exposes a
  `loadError` error-message string (null for up to 10s after navigating to a workout until
  the viewer is known — auth loading, `users.current` pending, or an
  authenticated viewer whose `users` row has not synced yet), because
  those queries throw for non-followers (#110)
  and plain `useQuery` would crash `live.tsx` on render.
  `profile/edit` renders `{isPending && <FullscreenSpinner/>}` + `{isSuccess && …}`
  with string bodyweight state and an awaited, `try`/`catch`ed save with a
  `toast.danger` on failure; `WorkoutForm.onSave` likewise awaits the mutation
  with `try`/`catch` and guards against a cleared title / zero duration (Save
  disabled with inline feedback) so `createWorkout` does not throw silently.
  The only pagination is `usePaginatedQuery` in `workout-feed.tsx` (`initialNumItems: 5`)
  with `react-intersection-observer` `InView` + `loadMore`.
- Context hooks collapse their query results into a `useMemo`'d object, so no
  `isPending`/`isError` survives into the context — except `use-active-workout.ts`,
  which exposes a `loadError` string (see the exception above), and `use-post.ts`,
  which reads `workouts.details` via `useQuery_experimental`
  (`throwOnError: false`) and exposes an `isPending` flag plus a
  `loadError` boolean so `post-details.tsx` can tell loading apart from a
  resolved `null` (missing workout/owner) or a query error instead of
  spinning forever. `use-profile.ts` reads every query via `useQuery_experimental`
  (`throwOnError: false`) and exposes `isError` plus a per-query
  `workoutsError` (so `profile-workouts.tsx` distinguishes a failed
  `workouts.get` from loading) and an `isUsernameLookup` discriminator
  (a resolved `null` profile user is a not-found only in `username`
  mode; own-profile mode mirrors `users.current`, whose `null` is
  transient); its flags (`isOwner`/`isVisitor`/`isFollowee`/`isFollower`)
  are tri-state and its `followers`/`followees` lists and
  `numFollowers`/`numFollowees` totals stay `undefined` while loading
  (no `?? false`/`?? []`/`?? 0` coercion).
  `workouts.get` returns `null` for an explicit-but-missing user and `[]`
  only when `userId` is omitted, so "no workouts" and "unknown user" are
  distinguishable. `home/search/page-client.tsx` is the exception: it
  renders its raw `useQuery` result directly, showing a `FullscreenSpinner`
  whenever `users === undefined` (so the spinner reappears on every search).
- Mutations: `useMutation` from `convex/react`, usually fire-and-forget with no
  `await`/`try`/`catch`. Eleven call sites use `toast.danger(...)` on
  failure or client-side validation (live navbar, `workout/page-client.tsx`, `create-exercise-form.tsx`
  ×3, `routine-editor.tsx`, `profile/edit/page-client.tsx`, sick-leave
  navbar, `ConfirmationDialog`, `BodyweightModal`, `NotificationSwitch`).
  `ConfirmationDialog` and `BodyweightModal` await their mutation before
  closing, so a failed delete/set stays open with the toast. Optimistic updates via
  `.withOptimisticUpdate(localStore…)` exist in only three files (seven sites) and must match the
  exact query + args — `use-active-workout.ts`'s `removeExercise`/`setBodyweight`
  deliberately translate mutation `{workoutId}` to query `{id: workoutId}` in the
  updater (correct re-keying; the index guards from
  `src/utils/workout/optimistic-guards.ts` silently skip the patch when the
  cached exercise/set indices are stale). `use-post.ts`'s `toggleLike` updates
  both the `details` cache (via `getQuery`, skipped when pending/`null` or a
  different workout) and the `paginatedWorkouts` caches independently;
  `if (!currentUser) return` skips both patches while `users.current` loads.
  `removeWorkout` evicts shape-specifically from `paginatedWorkouts`
  (`entry.workout._id`), `workouts.get` (`doc._id`), and `details` (set to
  `null` on match).
- No known hook-order violations found on audit (Dec 2026): the early returns in
  `workout-post.tsx`, `workout-muscle-split.tsx`, and `workout-stats.tsx` all
  follow their hooks, as in the safe examples (`live.tsx`, `profile-page.tsx`).
  Conditional hooks: `use-post.ts` (`workoutId ? { workoutId } : "skip"`
  arg), `use-profile.ts` (`username ? byUsername : current` — both
  stable only because each mount has a fixed mode; toggling the arg between
  renders breaks hook order). `use-drawer-menu.ts` / `exercises-drawer.tsx`
  call `useOverlayState()` unconditionally and only prefer a caller-supplied
  disclosure.

## Feature house style

- Each feature folder has `use-<feature>.ts` (returns a `useMemo`'d object typed as
  `UseXReturn`) + `<feature>-context.ts` using `createContext` from
  the local `createContext` from `@/components/create-context` (React-native
  replacement for the removed `@heroui/react-utils`) returning a `[Provider, useXContext]` tuple with
  `strict: true` (except `drawer-menu`, which passes `strict: false` explicitly, so its context hook
  returns `undefined` instead of throwing). Wrappers mount providers per-page,
  never globally (exceptions: `ColorThemeProvider` and `ServiceWorker`,
  both mounted globally in `src/app/providers.tsx` — the former so the
  stored theme applies before first paint, the latter so `/sw.js`
  registers on every page and the notification switch has one owner).
  Deviations: `routine/use-routine.ts` owns only `errors`
  (title/exercises state lives in the page); `drawer-menu`'s hook is the only
  non-`useMemo` one; `service-worker` uses `name: "ServiceWorker"` (not
  `"*Context"`); `calendar` is the only context hook using
  `useQueryWithStatus`; `use-post` exposes `toggleLike`/`addComment` as
  `undefined` when there's no workout data; `workout/` has no hook/context pair
  (it only consumes `Post` context). `RoutineEditor` imports its navbar from the
  app route (`@/app/(member-area)/workout/(routine)/navbar`), so it isn't
  reusable outside the `Routine` provider tree; `create-exercise-drawer.tsx`
  wraps the `Drawer` in `<Exercises>` but the form never calls `useExercisesContext`.
- `immer`/`use-immer` are installed but unused — plain `useState` + `underscore`
  (`_`) chaining for data shaping. Only persistence is `use-local-storage` in
  `create-routine/page-client.tsx` (`jim-create-routine-*` keys); `edit-routine` uses plain
  `useState` plus a render-phase adjustment syncing from the query (same
  pattern as `BodyweightModal`/`DebouncedInput`), gated by a dirty flag set
  through wrapped setters and cleared on successful save, so refetches do
  not overwrite in-progress edits.
- Forms: no form/validation library. HeroUI `Form` with
  `validationBehavior="native"` (or `"aria"`), either uncontrolled `FormData` or
  controlled `useState`; select options come from `*Validator.members` imported
  from `@/convex/schema`; single/multi-selects are modeled as `Set`s. Shared inputs:
  `InputField` (`numberOnly`, `allowDecimals`) and `DebouncedInput`, which commits
  only on blur (no timer) — that's what live-workout set inputs use. The create
  exercise form's muscle-group handlers diff newly added groups against
  synchronous ref mirrors (updated in the handler, not render-time state)
  and apply removals and default weights through functional updaters, so
  rapid successive selection changes compose against the latest state
  instead of clobbering each other.
- `PageContainer` mounts each navbar once, as a `fixed` `z-50`
  `backdrop-blur` bar (`max-w-5xl`) for both `topNavbar` and `bottomNavbar`,
  reserving its height with a measured spacer (measured in an effect on
  mount via `getBoundingClientRect` — on the first effect flush, not
  waiting for the observer's first async callback, though the initial
  height-0 spacer may still paint once — then kept correct by a
  `ResizeObserver` on the nav ref for later resizes).
  The bottom spacer replaces the old in-flow `iphone-safe-inset` wrapper, since
  the measured nav height already includes the inset. `DrawerPageContainer`
  also mounts each once.

## Overlays, inputs & small components

- Overlays use HeroUI `useOverlayState` (`{isOpen, open, close, toggle, setOpen}`):
  `DrawerMenu` (`placement="bottom"`) takes named props — `trigger?` (usually
  `<DrawerMenuTrigger>`), required `content` (usually `<DrawerMenuContent>`),
  and optional caller-owned `disclosure`. `SupersetDrawer` is the sole
  trigger-less user (externally-owned disclosure, consumed by
  `DrawerMenuContent`, which closes it via the `Menu` `onAction`). The
  render-prop drawers (`ExercisesDrawer`/`CreateExerciseDrawer`,
  `children(onOpen)`) are a separate, incompatible kind for full-page
  right Drawers — do not mix them with `DrawerMenu`. Full-page right Drawers
  use `placement="right"` with `className="h-full w-full max-w-none"` (v3
  compound `Drawer`). `ConfirmationDialog` requires a `disclosure` and an
  `onConfirm` prop; optional `children` render as a body/description above
  the buttons. `BackButton` uses `router.back()` unless
  `window.history.length <= 1` (pure helper `shouldUseFallback` in
  `src/utils/back-button.ts`), in which case it `push`es `fallbackUrl`
  (default `"/"`). `zap()` from `@/utils/vibration` gives haptic feedback
  on press handlers.
- `DebouncedInput` defers a parent's `value` change that arrives while focused
  and applies it on blur, instead of overwriting in-progress typing — except
  that typing after the deferred prop arrived makes the local value win on
  blur (committed via `onValueChange`). Its `autoSelect` prop selects all text
  on focus (only it, not `InputField`, has such a prop), and `InputField`'s
  number sanitizer keeps the _first separator_ and drops every later one when
  multiple separators are present.
- `Pressable` + inner `<div role="button">` is the established pattern, not a
  nested-interactive bug: `Pressable` provides press handling only, while the
  inner div carries `role="button"`, `aria-label`, and the `focus-visible`
  outline styles. Seen in `workout-post.tsx`, `workout-comments-preview.tsx`,
  `workout-set-indicator.tsx`, the `live.tsx` previous-set cell, and the
  profile drawers. Do not move the role/aria onto `Pressable` or drop the
  inner `role` without first verifying `Pressable` forwards those props.
- Floating labels in `create-exercise-form.tsx` are `pointer-events-none`
  absolute overlays (`top-1.5 left-3`, over the input's `pt-6` padding), so
  clicks pass through to the input/trigger beneath and focus still works;
  label association relies on HeroUI's internal wiring. Do not remove
  `pointer-events-none` — the overlay would intercept clicks on the padded
  input area.
  `TextareaWithMentions` only fires `api.users.search` while an `@`
  mention is being typed (skips otherwise). Form guards are largely presentational: `InputField` defaults to
  `type="text"` (the searchbox role appears only when a caller passes
  `type="search"`), so `type="number"`/`min` on the live set grid is dead;
  numeric keyboards come from `inputMode` derived from `numberOnly`/
  `allowDecimals` in `InputField`),
  `parseInt`/`parseFloat` without `NaN` checks are rescued only by
  `updateSetData`'s `isFinite` guard, and `profile/edit`'s Save-disabled check
  compares a number to a string (`80 !== "80"`). `user.link` is stored verbatim
  and rendered with an `https://` prefix only when it has no whitespace/`@`/`\`
  or `://` (so a correctly entered `https://example.com` is not double-prefixed);
  exercise
  `imageURL` is never writable (`exercises.create` takes no such arg), so
  `ExerciseAvatar` (`src/components/exercise-avatar.tsx`) renders a
  two-letter monogram from the exercise name via `exerciseInitials`
  (`src/utils/workout/exercise-initials.ts`) when it is missing, over a
  gradient from `public/avatars/` hashed stably from the two letters
  via `exerciseAvatarBackground` (`src/utils/workout/exercise-avatar-background.ts`).

## Design skills

- New feature folder, component family, or a new component in an
  existing feature folder, and reshaping the look/aesthetic of an
  existing component: load `frontend-design` first (aesthetic
  direction), then `ui-ux-pro-max` (structure/UX). Other existing
  component edits, polish, navigation, and charts (with
  `docs/agent/dates-charts.md`): `ui-ux-pro-max`. See
  `docs/agent/frontend-skills.md` — Jim's rules above override both
  skills.
