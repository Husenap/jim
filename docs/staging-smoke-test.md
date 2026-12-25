# Staging smoke test suite — Jim

Manual verification of the deployed staging (non-production) build. Written
against `dev` at `2eb9f4b` (PR #156), covering everything merged in PRs
#97–#156, with extra depth on the lint / react-hooks fixes (#98–#102, #104,
#105) and the shared-utils work. The Playwright E2E suite (`e2e/`, 52 tests,
local `next dev` and staging mirrors) now covers part of this: every item
marked `— E2E:` is asserted by it (see §18 for the full audit; last verified
52/52 on local and on staging, 2026-12-25, `dev` at `cab9900`). Unmarked
items and items marked `E2E: partial` still need a human pass.

## How to use this document

1. Do §0 (setup) once per testing session.
2. Run **P0 first** — §1, §3, §8, §10, plus the follow/finish paths in §5.
   P0 = the app is unusable or data is lost if it fails.
3. Then **P1** (everything else), then **P2** (polish / edge cases).
4. Tick each item: `- [x]` pass, `- [ ]` fail, and add `**FAIL:**` with the
   bug-report template in §17. Items already ticked with `— E2E:` are
   covered by the Playwright suite; re-tick only if you re-verify by hand.
   Do **not** file bugs for anything in §15 (known-bad, already filed) —
   confirm it still behaves as described instead and note "known #NNN" in
   the margin.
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
- [x] Sign in with **Account A** (primary tester). Confirm the user record — E2E: `e2e/global.setup.ts`
      appears in Convex (avatar/name load, not a blank profile).
- [x] Sign in with **Account B** in a second browser profile / private — E2E: `e2e/global.setup.ts`
      window (spectator, follower). Account B must be a different Clerk user.
- [ ] (Optional but recommended) **Account C** for unfollowed/discovery
      checks — B following A is enough for most of the suite.
- [ ] Test on **desktop** (wide viewport) and once on a **mobile viewport**
      (≈390 px, e.g. device toolbar). Bottom nav, drawers and the live grid
      are mobile-first; many regressions only show narrow.
- [ ] Test once in **light** and once in **dark** theme (§12). — E2E: partial (`e2e/settings-theme.spec.ts` — System + chart themes untested)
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

- [x] **P0** Signed out: visiting `/` shows the welcome hero with Sign In. — E2E: `e2e/unauthenticated.spec.ts`
      No redirect loop.
- [ ] **P0** Signed out: directly opening `/home`, `/workout`, `/profile`, — E2E: partial (`e2e/unauthenticated.spec.ts` — redirect-away only; sign-in target and post-sign-in landing unasserted)
      `/user/<anyone>`, `/post/<any>` each redirects to sign-in (Clerk),
      and after signing in lands somewhere sensible (not a 404).
- [x] **P0** Signed in: opening `/` redirects to `/profile`. — E2E: `e2e/authenticated-routing.spec.ts`
- [ ] Signed in: refreshing `/home`, `/workout/live/<id>`, `/post/<id>` — E2E: partial (`e2e/owner-live.spec.ts`, `e2e/post-detail.spec.ts` — refresh/reload on live + post only; `/home` refresh and no-welcome-flash unasserted)
      keeps the session; no flash of the welcome page.
- [ ] Sign out (Settings → §12) returns to the welcome page; protected — E2E: partial (`e2e/signout.spec.ts` — protected-routes-redirect-again unasserted)
      routes then redirect again.
- [ ] Sign back in as Account A; profile data is the same user as before — E2E: partial (`e2e/authenticated.spec.ts` — per-run profile-name check only)
      (no duplicate/blank user record).
- [x] Deep link: copy a `/post/<id>` URL from Account A, open it signed — E2E: `e2e/post-detail.spec.ts`
      in as Account B — post loads (public to members).
- [x] Deep link: copy `/user/<A-username>`; loads A's profile for B. — E2E: `e2e/authenticated.spec.ts`
- [ ] `/monitoring` (if reachable on staging) does not require sign-in and
      does not crash.
- [ ] Invalid `/post/<garbage-id>` and `/user/<nonexistent>` show a — E2E: pinned #157/#129 (`e2e/authenticated-routing.spec.ts` — desired not-found state not yet implemented)
      not-found / empty state, not an infinite spinner or a crash.

## 2. Global chrome — P1

- [ ] Bottom navbar shows Home, Workout, Profile; tapping each navigates. — E2E: partial (`e2e/authenticated.spec.ts` — visibility only; tapping not asserted)
- [ ] **P0** While an active workout exists (start one, §8), the bottom — E2E: partial (`e2e/owner-live.spec.ts` — Resume + discard; banner gone after finish unasserted)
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

- [x] **P0** As A: publish a workout (§10). As B (who does not follow A), — E2E: `e2e/feed.spec.ts`
      Home (followed tab) does **not** show it; Discovery tab does.
- [x] **P0** B follows A (§5). A's published workout now appears in B's — E2E: `e2e/feed.spec.ts`
      Home tab. Unfollow → it disappears.
- [x] **P0** Own workouts appear in own Home tab (self included). — E2E: `e2e/feed.spec.ts`
- [ ] Live strip: while A has an active workout (§8), B (follower) sees
      A's avatar with a "live" badge in the horizontal strip; non-follower
      C does not. Strip disappears when A finishes.
- [x] **P0** Scrolling the feed loads more pages (infinite scroll via — E2E: `e2e/feed.spec.ts`
      `loadMore`); no duplicates, no blank gap, newest first.
- [ ] Empty feed (fresh account, no followees, no posts): empty state,
      not a spinner forever.
- [ ] Post card shows author avatar/name, title, description, time, volume, — E2E: partial (`e2e/feed.spec.ts`, `e2e/post-detail.spec.ts` — heading/exercise text only)
      sets, exercise count, muscle split preview, like/comment counts.
- [ ] Tapping a post card opens the post detail (§4); tapping the author — E2E: partial (`e2e/post-detail.spec.ts`, `e2e/finish.spec.ts` — card body only; author tap untested)
      opens their profile.
- [ ] Like/comment counts on the card match the detail page after §4 actions.
- [ ] **Known-bad check only:** if the feed silently renders an empty page
      when the query errors, record "known #114" — do not file a new bug.

## 4. Post detail — P1 (P0 for like/comment persistence)

- [ ] **P0** Like a post as B: count/avatar updates immediately — E2E: partial (`e2e/post-detail.spec.ts`, `e2e/finish.spec.ts` — persistence/toggle/count only; like avatar and optimistic timing unasserted)
      (optimistic), persists after reload, and toggling again unlikes.
      Like your own post: works the same.
- [ ] **P0** Open comments via the count link / preview: drawer lists — E2E: partial (`e2e/post-detail.spec.ts` — drawer opens and posts; pre-existing author/text listing unasserted)
      existing comments with author + text.
- [ ] **P0** Post a comment as B; it appears for B and for A (realtime), — E2E: partial (`e2e/post-detail.spec.ts`, `e2e/finish.spec.ts` — own comment visible; A-side realtime, author, post-comment mention popover and empty-while-searching untested)
      with correct author. Comment with a mention `@<username>`: popover
      suggests matching users while typing; selecting one inserts the
      mention; the list is **empty while searching** (not stale results
      from the previous keystroke) — hooks-fix watch spot.
- [ ] Comment with no `@`: no popover. Comment on a post with zero — E2E: partial (`e2e/post-detail.spec.ts` — zero-comment drawer opens; no-`@` popover absence and empty preview unasserted)
      comments: preview area is empty, drawer opens fine.
- [ ] **P0** Workout stats block: duration, volume (kg), set count match — E2E: partial (`e2e/post-detail.spec.ts` — volume and set count only; duration unasserted)
      what was entered live (§8). Bodyweight-exercise sets count volume
      using the workout's bodyweight (see §15 #136 caveat).
- [ ] Muscle split: percentages sum to ~100%, bars/labels match the — E2E: partial (`e2e/post-detail.spec.ts`, `e2e/finish.spec.ts` — heading only)
      exercises, "show more" expands if present.
- [ ] Exercise details: each exercise lists its sets with type, reps,
      weight, superset colour; previous-workout note shows if set.
- [ ] Author's own post: delete affordance exists and asks for — E2E: partial (`e2e/post-detail.spec.ts`, `e2e/finish.spec.ts` — cancel keeps + feed removal; detail/Profile removal unasserted)
      confirmation; cancelling keeps the post; confirming removes it from
      detail, Home and Profile. (If delete is not exposed, note N/A and
      check `workouts.remove` is simply unused in UI.)
- [x] Share button: enabled on devices with Web Share (mobile), disabled — E2E: `e2e/post-detail.spec.ts` (desktop disabled)
      (greyed, no crash) on desktop browsers without `navigator.share`.
- [ ] Post detail for a workout with a single exercise / zero finished — E2E: partial (single exercise everywhere; zero-finished-sets untested)
      sets does not crash.

## 5. Profile & follow — P0 for follow, P1 otherwise

- [ ] **P0** Own profile (`/profile`): name, avatar, bio/link/bodyweight — E2E: partial (`e2e/authenticated.spec.ts`, `e2e/profile-extras.spec.ts` — name and empty state only)
      (if set), follower/following counts, Workouts list, Dashboard tiles.
- [ ] **P0** B views A's profile: Follow button present; Follow → counts — E2E: partial (`e2e/spectator.spec.ts`, `e2e/feed.spec.ts` — button state only; follower/following counts unasserted)
      increment on both sides, button becomes Unfollow, A's workouts appear
      in B's Home (§3). Unfollow reverses all of it.
- [x] Followers / Followees lists open and list the right people; tapping — E2E: `e2e/profile-extras.spec.ts`
      one navigates to their profile.
- [ ] Visitor view (B on A): no Edit affordance; Edit only on own profile. — E2E: partial (`e2e/profile-extras.spec.ts` — visitor only; own-profile Edit affordance unasserted)
- [x] Dashboard tiles navigate: Muscles → statistics, Exercises → exercise — E2E: `e2e/profile-extras.spec.ts`, `e2e/spectator.spec.ts`
      drawer, Bodyweight → measures, Calendar → calendar.
- [ ] **P0** Edit profile: change bio, link and bodyweight, save; reload — — E2E: partial (`e2e/spectator.spec.ts` — bio only; link/bodyweight, clear-stays-cleared and measures untested)
      values persist. Clear a field and save: it stays cleared (not
      resurrected from a stale query — render-sync hooks-fix watch spot).
      Change bodyweight then check §11 measures reflects it.
- [x] Profile with no workouts shows "No workouts yet." empty state. — E2E: `e2e/profile-extras.spec.ts`
- [ ] Profile share button behaves like §4 share.
- [ ] Opening another user's profile while a query is still loading shows
      a spinner, never the previous user's data.

## 6. Search & exercise library — P1

- [ ] **P0** Home → Search: type a username; matching users appear as you — E2E: partial (`e2e/spectator.spec.ts` — full-username fill only; typing-as-you-type, no-results, empty query and tap-to-profile untested)
      type; tapping one opens their profile; no results → "No users found."
      Empty query does not crash (lists everything or empty state — either
      is acceptable, record which).
- [x] Exercise drawer (from Profile dashboard, routine editor, live — E2E: `e2e/exercise-library.spec.ts`, `e2e/owner.spec.ts`, `e2e/live.spec.ts`
      workout): builtin exercises load; typing filters by name; selecting
      one inserts it into the current context (§7/§8).
- [ ] Filters: muscle-group and equipment selects narrow the list; clearing — E2E: partial (`e2e/exercise-library.spec.ts` — separate filters only; combined filters untested)
      a filter restores the full list; combined filters work together.
- [ ] Custom exercises: create one (name, equipment, primary muscle group, — E2E: partial (`e2e/owner.spec.ts`, `e2e/exercise-library.spec.ts` — name/equipment/primary/type only; secondary groups, bodyweight factor and validation untested)
      secondary groups, exercise type incl. bodyweight variants, bodyweight
      factor). Save → it appears in the list under custom and can be
      selected. Validation: submitting with a missing required field is
      rejected with feedback, not a silent dead button.
- [x] Created custom exercise is visible to the same account after reload; — E2E: `e2e/exercise-library.spec.ts`
      record whether Account B can see it (expected: no — custom is per-user;
      if B sees it, FAIL).
- [ ] Exercise list shows loading spinner while builtin/custom load, then
      content — no permanent spinner.

## 7. Routines — P1 (P0 for start-from-routine)

Hub: `/workout` (Quick Start, routines list). Editors: create / edit.

- [x] **P0** Quick Start begins an empty active workout (§8) without — E2E: `e2e/helpers/ui.ts` (`startEmptyWorkout`)
      picking a routine.
- [ ] **P0** Create routine: title + add exercises (drawer), save → appears — E2E: partial (`e2e/owner.spec.ts` — refresh-mid-draft local-storage untested)
      in the routines list. Refresh mid-draft: title/exercises survive
      (local-storage draft) — record result.
- [ ] Routine editor: add, remove, reorder (if supported), replace an — E2E: partial (`e2e/owner.spec.ts`, `e2e/routine-start.spec.ts` — add only; remove/reorder/replace/superset grouping untested)
      exercise, group exercises into a superset and ungroup them.
      Superset groups show consistent colours.
- [ ] **P1** Edit routine: open an existing routine, change title/add an — E2E: partial (`e2e/owner.spec.ts` — title only; adding an exercise and refetch-mid-edit untested)
      exercise, save; reload — change persists. **Hooks-fix watch spot:**
      editing must not be overwritten by a refetch mid-edit; type a title
      change, wait, then save — saved title must be the typed one.
- [x] Delete routine: confirmation, then gone from the list. Deleting — E2E: `e2e/owner.spec.ts`
      during an edit is not possible / does not corrupt state.
- [ ] Start workout from a routine: live workout opens pre-loaded with the — E2E: partial (`e2e/routine-start.spec.ts` — order only; supersets untested)
      routine's exercises in order and supersets intact.
- [ ] Routine with zero exercises: save/start behaviour is explicit — E2E: partial (`e2e/owner.spec.ts` — save validation only; starting an empty routine untested)
      (rejected with feedback or starts empty — record; a crash is FAIL).
- [ ] Under-construction items on `/workout` are visibly disabled / inert
      (not clickable into a dead page).
- [ ] Routine menu (per-routine actions) only offers actions valid for — E2E: partial (`e2e/owner.spec.ts` — Edit/Remove exercised; action exclusivity unasserted)
      that routine (start / edit / delete).

## 8. Live workout — owner — P0

Highest-risk area for the hooks fixes. Use Account A; B watches in §9.

### Starting

- [x] Start empty, from a routine (§7), and via Quick Start. URL is — E2E: `e2e/routine-start.spec.ts`, `e2e/owner-live.spec.ts`
      `/workout/live/<id>`; bottom banner appears (§2).
- [x] Starting a second workout while one is active: blocked or reuses the — E2E: `e2e/owner-live.spec.ts`
      existing one (record; creating two live workouts is FAIL).
- [ ] Live navbar shows elapsed timer ticking every second, total volume — E2E: partial (`e2e/owner-live.spec.ts` — finished/total count only; timer ticking and volume unasserted)
      and finished/total sets updating as you mark sets done.

### Set grid

- [ ] **P0** Enter reps and weight for a set; mark done. Header counters — E2E: partial (`e2e/owner-live.spec.ts` — counters only; volume and optimistic update unasserted)
      and volume update immediately (optimistic).
- [ ] Set type menu: Normal, Warm Up, Failure, Drop — each colours/labels — E2E: partial (`e2e/owner-live.spec.ts` — Warm Up only; Normal/Failure/Drop untested)
      the set distinctly and persists after reload.
- [ ] "Previous" column shows the last matching set from a prior workout
      for the same exercise; tapping it copies reps/weight/type. First-ever
      workout for an exercise: no previous, no crash.
- [ ] Add a set (count grows), remove a set (count shrinks). Removing the — E2E: partial (`e2e/owner-live.spec.ts` — removing a non-last set only)
      last set behaves sanely (no negative counts).
- [ ] **P0** Reps/weight edits commit on blur (DebouncedInput): type a — E2E: partial (`e2e/owner-live.spec.ts` — blur + reload persistence; mid-typing half-save untested)
      value, press Enter or tap elsewhere — value persists after reload.
      Mid-typing values must not half-save (e.g. "1" of "12").
- [ ] Empty reps/weight cells save as empty, not as 0 or NaN.
- [ ] Exercise menu: add exercise, remove exercise, replace exercise — E2E: partial (`e2e/helpers/ui.ts` — add only; remove/replace and bodyweight modal untested)
      (preserves set structure where applicable), bodyweight modal
      (set/clear bodyweight for the workout — affects volume, §4).
- [ ] Exercise note: typing in the note field commits on blur and — E2E: partial (`e2e/owner-live.spec.ts` — blur + reload persistence; realtime-refetch overwrite untested)
      persists; it is not overwritten by a realtime refetch mid-typing
      (watch spot).
- [ ] Superset drawer: pair two exercises; both get the same superset
      colour/group; ungroup restores individual colours. **Known-bad
      check only:** a single-member group left behind after joining
      another group is known #113 — record, don't file.
- [ ] Leaving the page mid-workout (navigate to Home) and returning via — E2E: partial (`e2e/owner-live.spec.ts` — Resume returns to the URL/table; sets/notes/supersets/timer unasserted)
      the bottom banner restores sets, notes, supersets and timer state.
- [ ] Refreshing mid-workout restores everything above. — E2E: partial (`e2e/owner-live.spec.ts` — values/done only; notes/supersets/timer unasserted)
- [ ] Two live views of the same workout (second tab) stay in sync. — E2E: partial (`e2e/live.spec.ts` — owner↔spectator only; same-user second tab untested)

## 9. Live workout — spectator — P1

- [ ] As B (follower of A): live strip (§3) → A's live workout opens. — E2E: partial (`e2e/live.spec.ts` — direct URL only; live strip untested)
- [ ] Spectator sees the same set grid, timer, volume, supersets and — E2E: partial (`e2e/live.spec.ts` — grid values and done count only)
      notes, updating **live** as A edits in the other window.
- [ ] **P0** Spectator has no editing controls: no set inputs, no Finish — E2E: partial (`e2e/live.spec.ts` — inputs disabled/readonly and no Finish; exercise menus unasserted)
      button, no exercise menus. Attempting to edit is impossible, not
      just hidden-but-callable via obvious UI.
- [ ] Non-follower C opening A's live URL directly: blocked/empty (record — E2E: pinned #110 (`e2e/live.spec.ts` — read-only spectate view asserted; blocking policy undecided)
      expected policy; a crash or full edit access is FAIL).
- [ ] Spectator's view updates when A finishes (§10): strip disappears,
      workout becomes a normal post.
- [ ] Spectator on the live page while A is idle: timer keeps ticking,
      no stale freeze.

## 10. Finish & publish — P0

- [x] **P0** Finish button is disabled until finished sets == total sets; — E2E: `e2e/owner-live.spec.ts`
      it enables exactly when the last set is marked done. (Finishing with
      undone sets must not be possible.)
- [ ] Finish opens a form: title, description, start/end times. Defaults — E2E: partial (`e2e/finish.spec.ts` — title/description filled; start/end defaults unasserted)
      look sane (start ≈ workout start, end ≈ now).
- [ ] **Hooks-fix watch spot (known quirk #135):** the form's "now" is a
      mount-time snapshot — if you wait several minutes in the open form
      and save without touching the end time, the published end time may be
      stale by that wait. Record observed behaviour; do not file (known
      #135), but a crash or a wildly wrong duration (hours off) is FAIL.
- [ ] Finish-form description mentions (`@user`): popover suggests users — E2E: partial (`e2e/finish.spec.ts` — suggestion/select/keep; empty-while-loading unasserted)
      as you type, empty while loading, selection inserts the mention —
      same expectations as §4. Saving keeps the mention text.
- [ ] Publish: active workout cleared, bottom banner gone, live URL no — E2E: partial (`e2e/finish.spec.ts`, `e2e/helpers/ui.ts` — profile/feed appearance only; banner and live-URL assertions missing)
      longer shows an editable workout, post appears in own Home and
      Profile, and (if B follows A) in B's Home.
- [ ] Published post's stats (§4) match the live totals at finish. — E2E: partial (`e2e/post-detail.spec.ts` — volume/sets only; duration unasserted)
- [x] Cancel/close the finish form: workout stays active and editable. — E2E: `e2e/owner-live.spec.ts`
- [ ] Changing start/end times in the form is reflected in the published
      post's duration.
- [ ] Abandoning: removing/discarding an active workout (if exposed) — E2E: partial (`e2e/helpers/ui.ts` — discard flows exercised; no-post-created unasserted)
      deletes it without creating a post.

## 11. Statistics, calendar, measures & sick leave — P1

### Statistics (`/profile/statistics`)

- [ ] After at least one published workout: muscle distribution renders — E2E: partial (`e2e/spectator.spec.ts` — page loads, no crash; charts/images unasserted)
      (bars/percentages), radar chart renders, muscle images load (static
      imports — no broken/blank images; watch spot for the image refactor).
- [ ] Numbers broadly agree with the workouts (e.g. a bench-only week
      shows chest/triceps dominant).
- [ ] Empty account (no workouts): empty/zero state, no NaN or blank chart — E2E: partial (`e2e/spectator.spec.ts` — `Loading` gone only; NaN/zero state unasserted)
      (a NaN denominator is known #149 — record, don't file).
- [ ] **Known-bad check only:** lower-back volume double-counted (#149) —
      confirm and record, don't file.

### Calendar (`/profile/calendar`)

- [ ] Month view marks workout days; today is highlighted; navigating — E2E: partial (`e2e/spectator.spec.ts` — empty state only)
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
- [x] No measurements yet: empty state, no crash. — E2E: `e2e/spectator.spec.ts`

### Sick leave (`/profile/(stats)/calendar/sick-leave`)

- [ ] Create a sick-leave range via the calendar navbar modal; it appears — E2E: partial (`e2e/spectator.spec.ts` — single-day today only; invalid end-before-start untested)
      on the calendar. Invalid ranges (end before start) are rejected.
- [x] Delete a sick leave (confirmation); it disappears from the calendar. — E2E: `e2e/spectator.spec.ts`
- [ ] **Known-bad check only:** west-of-UTC timezones may render the
      previous day (#133) — record your offset and what you saw; don't file.

## 12. Settings & notifications — P1

- [x] Settings page: notification switch, theme switcher, Clerk account — E2E: `e2e/signout.spec.ts`
      details, sign out (§1).
- [ ] Theme: Light / Dark / System switches the whole app immediately and — E2E: partial (`e2e/settings-theme.spec.ts` — Light/Dark persist; System and chart themes untested)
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
- [x] Sign out from Settings works (§1). — E2E: `e2e/signout.spec.ts`

## 13. Overlays, drawers & misc — P2

- [ ] Drawers (exercises, supersets, comments, exercise/set menus) open — E2E: partial (Escape/backdrop used in `e2e/post-detail.spec.ts`, `e2e/owner-live.spec.ts`; focus trapping untested)
      from the right, close via backdrop / close button / selecting an
      item where expected, and trap focus sensibly on mobile.
- [ ] Confirmation dialogs (delete routine/post, remove sick leave, — E2E: partial (Cancel/Confirm exercised in `e2e/owner.spec.ts`, `e2e/post-detail.spec.ts`, `e2e/spectator.spec.ts`; double-submit untested)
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

## 18. Playwright coverage audit (Dec 2026)

Audit of this document against the `e2e/` suite (52 tests: 4 projects ×
local/staging mirrors, `workers: 1`, throwaway `+clerk_test` users, per-test
data reset via `signInAs`). Verified 52/52 locally and on staging
(`jim-dev.husseintaher.eu`) on 2026-12-25 against `dev` at `cab9900`.

26 items are fully covered (ticked above, `— E2E:`); 57 are partial
(unticked, `— E2E: partial …`); 2 are pinned known-bad behaviour
(#157 + #129 on one checkbox, and #110). Everything else is manual-only.
The gaps, grouped
by what would take to close them:

**Not covered at all (largest gaps)**

- **Supersets end to end** (§7, §8, §9): no grouping/ungrouping, colour,
  start-from-routine superset, spectator superset, or #113 pin.
- **Live strip** (§3, §9): no test opens a workout from the followees
  strip; spectator entry is by direct URL only. Also **finish → spectator
  update** (§9) and **same-user second-tab sync** (§8).
- **Push notifications** (§12): switch presence only — no subscribe,
  trigger, delivery, or unsubscribe test. Same for Clerk account-details
  open/cancel and **mobile viewport** anywhere (all projects are
  Desktop Chrome; no 390 px checks, no `navigator.share` enabled case).
- **Statistics/calendar/measures with data** (§11): pages load with
  empty state only — no muscle-distribution/radar/image assertions, no
  month/year navigation, no bodyweight chart, and no #134/#149 pins.
- **Console/hydration watch list** (§14): no spec listens for console
  errors, so hook/hydration/purity warnings are entirely manual.
- **Previous-set column, empty set cells, bodyweight modal, exercise
  remove/replace, set types Normal/Failure/Drop** (§8); **post-card
  field completeness and card↔detail count parity** (§3/§4); **edit
  profile link/bodyweight/clear, follower counts, loading-spinner
  no-stale-data** (§5); **search no-results/empty query** (§6);
  **`/monitoring`** (§1); **slow-network 3G** (§13).

**Partial — small assertions missing**

- §1: redirect target and post-sign-in landing; `/home` refresh +
  no-flash; protected-again after sign-out.
- §2: bottom-nav tapping; banner gone after finish.
- §4: like avatar/optimistic timing; comment author + A-side realtime;
  post-comment mention popover; stats duration; muscle-split percentages.
- §5: edit-profile link/bodyweight/clear; follower/following counts.
- §6: combined filters; custom-exercise secondary groups, bodyweight
  factor, validation.
- §7: refresh-mid-draft; edit-routine add-exercise + refetch-mid-edit;
  start-from-routine supersets.
- §8: navbar timer/volume; set-edit volume; blur mid-typing; note
  realtime overwrite; banner/refresh restore of notes/supersets/timer.
- §9: spectator timer/volume; exercise-menu absence.
- §10: form start/end defaults; mention empty-while-loading; banner
  gone and live-URL behaviour after publish; start/end duration.
- §11: sick-leave invalid range; #133 timezone pin.
- §12: System theme, chart themes.
- §13: focus trapping; confirmation double-submit.
