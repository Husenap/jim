# Staging smoke test suite — Jim

Manual verification of the deployed staging (non-production) build. Written
against `dev` at `2eb9f4b` (PR #156), covering everything merged in PRs
#97–#156, with extra depth on the lint / react-hooks fixes (#98–#102, #104,
#105) and the shared-utils work. This is a **manual** suite: there is no CI
and no E2E test layer yet, so a human ticks boxes in a browser.

## How to use this document

1. Do §0 (setup) once per testing session.
2. Run **P0 first** — §1, §3, §8, §10, plus the follow/finish paths in §5.
   P0 = the app is unusable or data is lost if it fails.
3. Then **P1** (everything else), then **P2** (polish / edge cases).
4. Tick each item: `- [x]` pass, `- [ ]` fail, and add `**FAIL:**` with the
   bug-report template in §17. Do **not** file bugs for anything in
   §15 (known-bad, already filed) — confirm it still behaves as described
   instead and note "known #NNN" in the margin.
5. A section is only done when every P0 item in it passes. Record the
   staging URL, date, browser, account used, and build/`dev` commit in the
   sign-off block (§16).

Verdicts per item: **PASS** (expected behaviour), **FAIL** (regression or
new bug), **BLOCKED** (environment/account problem, not app behaviour),
**N/A** (e.g. push notifications on a browser without support).

## 0. Setup

- [ ] Staging URL opens; no console errors on first load; no Sentry-style
      error banner. (Note: `NEXT_PUBLIC_*` values are inlined at build time —
      if a feature looks dead, confirm the staging build was actually rebuilt.)
- [ ] Sign in with **Account A** (primary tester). Confirm the user record
      appears in Convex (avatar/name load, not a blank profile).
- [ ] Sign in with **Account B** in a second browser profile / private
      window (spectator, follower). Account B must be a different Clerk user.
- [ ] (Optional but recommended) **Account C** for unfollowed/discovery
      checks — B following A is enough for most of the suite.
- [ ] Test on **desktop** (wide viewport) and once on a **mobile viewport**
      (≈390 px, e.g. device toolbar). Bottom nav, drawers and the live grid
      are mobile-first; many regressions only show narrow.
- [ ] Test once in **light** and once in **dark** theme (§12).
- [ ] Note your **timezone**. Date-sensitive items (§11) behave differently
      west/east of UTC; record the offset used.
- [ ] Use recognisable test data everywhere: titles/comments prefixed
      `SMOKE-`, usernames chosen so search is unambiguous. Clean up after
      yourself (§17) so repeated runs stay meaningful.
- [ ] Prefer a desktop browser with push permission available for §12; use
      a second device/browser for live-spectator tests (§9) so both
      sessions are truly simultaneous.

## 1. Auth & routing — P0

Proxy rules (`src/proxy.ts`): only `/monitoring(.*)` is public; `/home`,
`/workout`, `/profile`, `/user`, `/post` require sign-in; a signed-in user
visiting any other route is redirected to `/profile`.

- [ ] **P0** Signed out: visiting `/` shows the welcome hero with Sign In.
      No redirect loop.
- [ ] **P0** Signed out: directly opening `/home`, `/workout`, `/profile`,
      `/user/<anyone>`, `/post/<any>` each redirects to sign-in (Clerk),
      and after signing in lands somewhere sensible (not a 404).
- [ ] **P0** Signed in: opening `/` redirects to `/profile`.
- [ ] Signed in: refreshing `/home`, `/workout/live/<id>`, `/post/<id>`
      keeps the session; no flash of the welcome page.
- [ ] Sign out (Settings → §12) returns to the welcome page; protected
      routes then redirect again.
- [ ] Sign back in as Account A; profile data is the same user as before
      (no duplicate/blank user record).
- [ ] Deep link: copy a `/post/<id>` URL from Account A, open it signed
      in as Account B — post loads (public to members).
- [ ] Deep link: copy `/user/<A-username>`; loads A's profile for B.
- [ ] `/monitoring` (if reachable on staging) does not require sign-in and
      does not crash.
- [ ] Invalid `/post/<garbage-id>` and `/user/<nonexistent>` show a
      not-found / empty state, not an infinite spinner or a crash.

## 2. Global chrome — P1

- [ ] Bottom navbar shows Home, Workout, Profile; tapping each navigates.
- [ ] **P0** While an active workout exists (start one, §8), the bottom
      navbar shows the active-workout banner/Play affordance; tapping it
      returns to the live workout. After finishing (§10) the banner is gone.
- [ ] Top navbars appear **once visually** (placeholder + fixed mount is
      internal; a duplicated visible navbar is a FAIL).
- [ ] Back buttons navigate back one level, not to `/`.
- [ ] Fullscreen spinner shows briefly on first load of Home/Profile/Post,
      then content replaces it (no spinner stuck over content).
- [ ] Pulling data after another tab changed it (e.g. B likes a post, A is
      on Home) updates without a manual refresh (Convex realtime).
- [ ] No horizontal scroll on mobile viewport on Home, Profile, Post,
      Live, Routine editor.

## 3. Home feed & live strip — P0/P1

Feed is `workouts.paginatedWorkouts`; Home has a Home/Discovery tab
(`discovery` flag) and a live-followees strip (`activeWorkouts.followees`).

- [ ] **P0** As A: publish a workout (§10). As B (who does not follow A),
      Home (followed tab) does **not** show it; Discovery tab does.
- [ ] **P0** B follows A (§5). A's published workout now appears in B's
      Home tab. Unfollow → it disappears.
- [ ] **P0** Own workouts appear in own Home tab (self included).
- [ ] Live strip: while A has an active workout (§8), B (follower) sees
      A's avatar with a "live" badge in the horizontal strip; non-follower
      C does not. Strip disappears when A finishes.
- [ ] **P0** Scrolling the feed loads more pages (infinite scroll via
      `loadMore`); no duplicates, no blank gap, newest first.
- [ ] Empty feed (fresh account, no followees, no posts): empty state,
      not a spinner forever.
- [ ] Post card shows author avatar/name, title, description, time, volume,
      sets, exercise count, muscle split preview, like/comment counts.
- [ ] Tapping a post card opens the post detail (§4); tapping the author
      opens their profile.
- [ ] Like/comment counts on the card match the detail page after §4 actions.
- [ ] **Known-bad check only:** if the feed silently renders an empty page
      when the query errors, record "known #114" — do not file a new bug.

## 4. Post detail — P1 (P0 for like/comment persistence)

- [ ] **P0** Like a post as B: count/avatar updates immediately
      (optimistic), persists after reload, and toggling again unlikes.
      Like your own post: works the same.
- [ ] **P0** Open comments via the count link / preview: drawer lists
      existing comments with author + text.
- [ ] **P0** Post a comment as B; it appears for B and for A (realtime),
      with correct author. Comment with a mention `@<username>`: popover
      suggests matching users while typing; selecting one inserts the
      mention; the list is **empty while searching** (not stale results
      from the previous keystroke) — hooks-fix watch spot.
- [ ] Comment with no `@`: no popover. Comment on a post with zero
      comments: preview area is empty, drawer opens fine.
- [ ] **P0** Workout stats block: duration, volume (kg), set count match
      what was entered live (§8). Bodyweight-exercise sets count volume
      using the workout's bodyweight (see §15 #136 caveat).
- [ ] Muscle split: percentages sum to ~100%, bars/labels match the
      exercises, "show more" expands if present.
- [ ] Exercise details: each exercise lists its sets with type, reps,
      weight, superset colour; previous-workout note shows if set.
- [ ] Author's own post: delete affordance exists and asks for
      confirmation; cancelling keeps the post; confirming removes it from
      detail, Home and Profile. (If delete is not exposed, note N/A and
      check `workouts.remove` is simply unused in UI.)
- [ ] Share button: enabled on devices with Web Share (mobile), disabled
      (greyed, no crash) on desktop browsers without `navigator.share`.
- [ ] Post detail for a workout with a single exercise / zero finished
      sets does not crash.

## 5. Profile & follow — P0 for follow, P1 otherwise

- [ ] **P0** Own profile (`/profile`): name, avatar, bio/link/bodyweight
      (if set), follower/following counts, Workouts list, Dashboard tiles.
- [ ] **P0** B views A's profile: Follow button present; Follow → counts
      increment on both sides, button becomes Unfollow, A's workouts appear
      in B's Home (§3). Unfollow reverses all of it.
- [ ] Followers / Followees lists open and list the right people; tapping
      one navigates to their profile.
- [ ] Visitor view (B on A): no Edit affordance; Edit only on own profile.
- [ ] Dashboard tiles navigate: Muscles → statistics, Exercises → exercise
      drawer, Bodyweight → measures, Calendar → calendar.
- [ ] **P0** Edit profile: change bio, link and bodyweight, save; reload —
      values persist. Clear a field and save: it stays cleared (not
      resurrected from a stale query — render-sync hooks-fix watch spot).
      Change bodyweight then check §11 measures reflects it.
- [ ] Profile with no workouts shows "No workouts yet." empty state.
- [ ] Profile share button behaves like §4 share.
- [ ] Opening another user's profile while a query is still loading shows
      a spinner, never the previous user's data.

## 6. Search & exercise library — P1

- [ ] **P0** Home → Search: type a username; matching users appear as you
      type; tapping one opens their profile; no results → "No users found."
      Empty query does not crash (lists everything or empty state — either
      is acceptable, record which).
- [ ] Exercise drawer (from Profile dashboard, routine editor, live
      workout): builtin exercises load; typing filters by name; selecting
      one inserts it into the current context (§7/§8).
- [ ] Filters: muscle-group and equipment selects narrow the list; clearing
      a filter restores the full list; combined filters work together.
- [ ] Custom exercises: create one (name, equipment, primary muscle group,
      secondary groups, exercise type incl. bodyweight variants, bodyweight
      factor). Save → it appears in the list under custom and can be
      selected. Validation: submitting with a missing required field is
      rejected with feedback, not a silent dead button.
- [ ] Created custom exercise is visible to the same account after reload;
      record whether Account B can see it (expected: no — custom is per-user;
      if B sees it, FAIL).
- [ ] Exercise list shows loading spinner while builtin/custom load, then
      content — no permanent spinner.

## 7. Routines — P1 (P0 for start-from-routine)

Hub: `/workout` (Quick Start, routines list). Editors: create / edit.

- [ ] **P0** Quick Start begins an empty active workout (§8) without
      picking a routine.
- [ ] **P0** Create routine: title + add exercises (drawer), save → appears
      in the routines list. Refresh mid-draft: title/exercises survive
      (local-storage draft) — record result.
- [ ] Routine editor: add, remove, reorder (if supported), replace an
      exercise, group exercises into a superset and ungroup them.
      Superset groups show consistent colours.
- [ ] **P1** Edit routine: open an existing routine, change title/add an
      exercise, save; reload — change persists. **Hooks-fix watch spot:**
      editing must not be overwritten by a refetch mid-edit; type a title
      change, wait, then save — saved title must be the typed one.
- [ ] Delete routine: confirmation, then gone from the list. Deleting
      during an edit is not possible / does not corrupt state.
- [ ] Start workout from a routine: live workout opens pre-loaded with the
      routine's exercises in order and supersets intact.
- [ ] Routine with zero exercises: save/start behaviour is explicit
      (rejected with feedback or starts empty — record; a crash is FAIL).
- [ ] Under-construction items on `/workout` are visibly disabled / inert
      (not clickable into a dead page).
- [ ] Routine menu (per-routine actions) only offers actions valid for
      that routine (start / edit / delete).

## 8. Live workout — owner — P0

Highest-risk area for the hooks fixes. Use Account A; B watches in §9.

### Starting

- [ ] Start empty, from a routine (§7), and via Quick Start. URL is
      `/workout/live/<id>`; bottom banner appears (§2).
- [ ] Starting a second workout while one is active: blocked or reuses the
      existing one (record; creating two live workouts is FAIL).
- [ ] Live navbar shows elapsed timer ticking every second, total volume
      and finished/total sets updating as you mark sets done.

### Set grid

- [ ] **P0** Enter reps and weight for a set; mark done. Header counters
      and volume update immediately (optimistic).
- [ ] Set type menu: Normal, Warm Up, Failure, Drop — each colours/labels
      the set distinctly and persists after reload.
- [ ] "Previous" column shows the last matching set from a prior workout
      for the same exercise; tapping it copies reps/weight/type. First-ever
      workout for an exercise: no previous, no crash.
- [ ] Add a set (count grows), remove a set (count shrinks). Removing the
      last set behaves sanely (no negative counts).
- [ ] **P0** Reps/weight edits commit on blur (DebouncedInput): type a
      value, press Enter or tap elsewhere — value persists after reload.
      Mid-typing values must not half-save (e.g. "1" of "12").
- [ ] Empty reps/weight cells save as empty, not as 0 or NaN.
- [ ] Exercise menu: add exercise, remove exercise, replace exercise
      (preserves set structure where applicable), bodyweight modal
      (set/clear bodyweight for the workout — affects volume, §4).
- [ ] Exercise note: typing in the note field commits on blur and
      persists; it is not overwritten by a realtime refetch mid-typing
      (watch spot).
- [ ] Superset drawer: pair two exercises; both get the same superset
      colour/group; ungroup restores individual colours. **Known-bad
      check only:** a single-member group left behind after joining
      another group is known #113 — record, don't file.
- [ ] Leaving the page mid-workout (navigate to Home) and returning via
      the bottom banner restores sets, notes, supersets and timer state.
- [ ] Refreshing mid-workout restores everything above.
- [ ] Two live views of the same workout (second tab) stay in sync.

## 9. Live workout — spectator — P1

- [ ] As B (follower of A): live strip (§3) → A's live workout opens.
- [ ] Spectator sees the same set grid, timer, volume, supersets and
      notes, updating **live** as A edits in the other window.
- [ ] **P0** Spectator has no editing controls: no set inputs, no Finish
      button, no exercise menus. Attempting to edit is impossible, not
      just hidden-but-callable via obvious UI.
- [ ] Non-follower C opening A's live URL directly: blocked/empty (record
      expected policy; a crash or full edit access is FAIL).
- [ ] Spectator's view updates when A finishes (§10): strip disappears,
      workout becomes a normal post.
- [ ] Spectator on the live page while A is idle: timer keeps ticking,
      no stale freeze.

## 10. Finish & publish — P0

- [ ] **P0** Finish button is disabled until finished sets == total sets;
      it enables exactly when the last set is marked done. (Finishing with
      undone sets must not be possible.)
- [ ] Finish opens a form: title, description, start/end times. Defaults
      look sane (start ≈ workout start, end ≈ now).
- [ ] **Hooks-fix watch spot (known quirk #135):** the form's "now" is a
      mount-time snapshot — if you wait several minutes in the open form
      and save without touching the end time, the published end time may be
      stale by that wait. Record observed behaviour; do not file (known
      #135), but a crash or a wildly wrong duration (hours off) is FAIL.
- [ ] Finish-form description mentions (`@user`): popover suggests users
      as you type, empty while loading, selection inserts the mention —
      same expectations as §4. Saving keeps the mention text.
- [ ] Publish: active workout cleared, bottom banner gone, live URL no
      longer shows an editable workout, post appears in own Home and
      Profile, and (if B follows A) in B's Home.
- [ ] Published post's stats (§4) match the live totals at finish.
- [ ] Cancel/close the finish form: workout stays active and editable.
- [ ] Changing start/end times in the form is reflected in the published
      post's duration.
- [ ] Abandoning: removing/discarding an active workout (if exposed)
      deletes it without creating a post.

## 11. Statistics, calendar, measures & sick leave — P1

### Statistics (`/profile/statistics`)

- [ ] After at least one published workout: muscle distribution renders
      (bars/percentages), radar chart renders, muscle images load (static
      imports — no broken/blank images; watch spot for the image refactor).
- [ ] Numbers broadly agree with the workouts (e.g. a bench-only week
      shows chest/triceps dominant).
- [ ] Empty account (no workouts): empty/zero state, no NaN or blank chart
      (a NaN denominator is known #149 — record, don't file).
- [ ] **Known-bad check only:** lower-back volume double-counted (#149) —
      confirm and record, don't file.

### Calendar (`/profile/calendar`)

- [ ] Month view marks workout days; today is highlighted; navigating
      months back/forward works; days with workouts link to the right post
      if tappable.
- [ ] Year view aggregates months; multi-year view aggregates years.
      Switching views does not lose scroll/state unexpectedly.
- [ ] **Known-bad check only:** months containing only sick leave (no
      workouts) and calendar-boundary windows behave as in #134 — record,
      don't file.

### Measures (`/profile/measures`)

- [ ] Bodyweight history chart renders points after setting bodyweight
      (§5 edit profile and/or live bodyweight modal). X-axis dates and
      Y-axis weights are plausible.
- [ ] No measurements yet: empty state, no crash.

### Sick leave (`/profile/(stats)/calendar/sick-leave`)

- [ ] Create a sick-leave range via the calendar navbar modal; it appears
      on the calendar. Invalid ranges (end before start) are rejected.
- [ ] Delete a sick leave (confirmation); it disappears from the calendar.
- [ ] **Known-bad check only:** west-of-UTC timezones may render the
      previous day (#133) — record your offset and what you saw; don't file.

## 12. Settings & notifications — P1

- [ ] Settings page: notification switch, theme switcher, Clerk account
      details, sign out (§1).
- [ ] Theme: Light / Dark / System switches the whole app immediately and
      persists after reload; charts (§11) switch light/dark theme too.
      Theme control shows a skeleton only before hydration, then the
      selector (no stuck skeleton).
- [ ] Notifications ON (push-capable browser, permission granted): switch
      turns on, subscription persists after reload. Trigger a notifiable
      event (e.g. B likes/follows A, or A finishes a workout B follows —
      per `actions.sendNotification`) and confirm a push arrives.
      **Known-bad check only:** a silently lost push after the
      `runAfter` rollback is known #124 — record, don't file.
- [ ] Notifications OFF: switch turns off, subscription removed; no more
      pushes. Unsupported browser (no push): switch disabled, no crash.
- [ ] Clerk account details: opening them shows the Clerk account UI,
      not a broken page; cancelling returns to Settings.
- [ ] Sign out from Settings works (§1).

## 13. Overlays, drawers & misc — P2

- [ ] Drawers (exercises, supersets, comments, exercise/set menus) open
      from the right, close via backdrop / close button / selecting an
      item where expected, and trap focus sensibly on mobile.
- [ ] Confirmation dialogs (delete routine/post, remove sick leave,
      discard active workout): Cancel keeps state; Confirm performs the
      action once (no double-submit on fast double-tap).
- [ ] Menus do not overflow the viewport on a 390 px screen; text wraps
      instead of clipping.
- [ ] Vibration feedback on like (mobile) is optional — if absent, N/A.
- [ ] No layout shift / content flash when switching between tabs rapidly.
- [ ] Slow-network pass (throttle to 3G): spinners appear instead of
      blank pages; no uncaught errors in the console.

## 14. Regression watch list — lint / hooks fixes

Cross-cutting checks for the specific fixes merged in #98–#102, #104, #105.
If any item here fails, treat it as P0 even if the feature section above
passed by luck.

- [ ] Hooks moved out of conditionals/loops still run correctly after
      repeated open/close of drawers (no "rendered more/fewer hooks"
      console errors) in: drawer menu, exercises drawer, post, profile,
      workout muscle split, workout post, workout stats.
- [ ] `useSyncExternalStore` mounts (theme, share, service worker): no
      hydration mismatch warnings in the console on first load.
- [ ] Render-time state sync (profile edit, routine editor, DebouncedInput)
      never shows one stale frame of the previous user's/routine's values
      after navigating between users or routines.
- [ ] No `Date.now()`-in-render purity warnings; timers still tick (live
      timer §8, finish form §10).
- [ ] Muscle images in Statistics load without a network `require()`-style
      failure (watch the Network tab: images are bundled/loaded, not 404s).
- [ ] Explicit-`any` / unescaped-entity / `prefer-const` fixes changed no
      behaviour: spot-check the touched calendar, measures, drawer-menu
      and input-field surfaces above.
- [ ] Optimistic updates (like, set edit) never leave the UI in a wrong
      state after a failed mutation (e.g. offline): value reverts or an
      error surfaces — not a permanently wrong count.

## 15. Known-bad — do not report (already filed)

Confirm these still behave as described; do not file duplicates. Fixing
them is tracked separately from this smoke run.

| #    | Behaviour                                                                                | Where to see it |
| ---- | ---------------------------------------------------------------------------------------- | --------------- |
| #113 | Superset single-member groups left behind after joining another group                    | §8 supersets    |
| #114 | Feed silently renders an empty page when the paginated query errors                      | §3              |
| #124 | Push `runAfter` rollback can silently lose a notification                                | §12             |
| #133 | Sick-leave dates render one day early west of UTC                                        | §11             |
| #134 | Statistics calendar-boundary window; sick-only months mis-rendered                       | §11             |
| #135 | Finish-form "now" is a mount-time snapshot; end time can go stale while the form is open | §10             |
| #136 | `calculateVolume` zeroes bodyweight sets when bodyweight is undefined                    | §4, §8          |
| #149 | Lower-back double-counted in muscle distribution; NaN chart denominator on empty data    | §11             |

## 16. Coverage matrix & sign-off

### Routes → section

| Route                                                                                          | Section     |
| ---------------------------------------------------------------------------------------------- | ----------- |
| `/` (welcome)                                                                                  | §1          |
| `/home`, `/home/search`                                                                        | §3, §6      |
| `/post/[postId]`                                                                               | §4          |
| `/profile`, `/profile/edit`, `/profile/settings`                                               | §5, §12     |
| `/profile/statistics`, `/profile/calendar`, `/profile/measures`, sick-leave                    | §11         |
| `/user/[username]`                                                                             | §5          |
| `/workout`, `/workout/(routine)/create-routine`, `/workout/(routine)/edit-routine/[routineId]` | §7          |
| `/workout/live/[workoutId]`                                                                    | §8, §9, §10 |
| `/monitoring` (public)                                                                         | §1          |

### Convex exports → section

| Module                               | Exports exercised (UI)                                                                                                                                                                                  | Section         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `users`                              | `current`, `byUsername`, `search`, `toggleFollow`, `isFollower`, `isFollowee`, `followers`, `followees`, `updateProfile`                                                                                | §1, §3, §5, §6  |
| `activeWorkouts`                     | `create`, `remove`, `get`, `exercises`, `current`, `followees`, `updateNote`, `updateSuperset`, `updateSet`, `addSet`, `removeSet`, `addExercise`, `removeExercise`, `replaceExercise`, `setBodyweight` | §3, §8, §9, §10 |
| `workouts`                           | `get`, `details`, `create`, `remove`, `paginatedWorkouts`, `toggleLike`                                                                                                                                 | §3, §4, §10     |
| `exercises`                          | `builtin`, `custom`, `create`                                                                                                                                                                           | §6, §7, §8      |
| `routines`                           | `custom`, `create`, `update`, `remove`, `get`                                                                                                                                                           | §7              |
| `comments`                           | `addComment`                                                                                                                                                                                            | §4              |
| `measurements`                       | `dates`, `bodyweight`, `setsPerMuscle`                                                                                                                                                                  | §11             |
| `sickLeaves`                         | `create`, `remove`, `get`                                                                                                                                                                               | §11             |
| `pushNotifications`                  | `subscribe`, `unsubscribe` (via service worker)                                                                                                                                                         | §12             |
| `actions` / `http` / `notifications` | `sendNotification`, Clerk webhook (`upsertFromClerk`, `deleteFromClerk`) — indirect, via sign-in, likes, follows, finishes                                                                              | §1, §12         |

Backend-only items (`functions.ts` custom builders, `migrations.ts`,
`pushNotifications.removeInvalidSubscription`) have no direct UI surface;
they are covered by the `convex-test` suite, not this document.

### Sign-off

- [ ] P0 all pass (or FAIL items filed with §17 template, known-bad aside).
- [ ] P1 all pass or explicitly deferred with a reason.
- [ ] P2 recorded (pass / fail / N/A).
- [ ] Staging URL: \_\_\_\_\_\_\_\_\_\_\_\_\_\_ Date: \_\_\_\_ Browser(s): \_\_\_\_\_\_\_\_\_\_\_
- [ ] Accounts used: A = \_\_\_\_ , B = \_\_\_\_ , C = \_\_\_\_ Timezone: \_\_\_\_\_\_\_\_\_\_
- [ ] `dev` commit tested: \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ Tester: \_\_\_\_\_\_\_\_\_\_\_\_\_

## 17. Reporting a failure & cleanup

Bug report template (one per FAIL, don't batch unrelated items):

```
Title: [staging] <area>: <one-line summary>
Staging URL / dev commit:
Account: A / B / C, device + viewport, timezone, theme
Steps: 1. … 2. …
Expected: …
Actual: …
Known-bad? checked §15 — yes (#NNN, do not file) / no
Screenshot/video + console errors:
```

Cleanup after the session:

- [ ] Delete `SMOKE-` test posts, routines and custom exercises created
      during the run (or leave them only if they are needed as fixtures
      for the next run — say so in the sign-off).
- [ ] Discard any leftover active workouts.
- [ ] Unfollow test accounts and turn notifications back off, unless a
      follow/subscription is wanted as a fixture.
