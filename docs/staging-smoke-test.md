# Staging smoke test suite — Jim

Manual verification of the deployed staging (non-production) build. Written
against `dev` at `2eb9f4b` (PR #156), covering everything merged in PRs
#97–#156, with extra depth on the lint / react-hooks fixes (#98–#102, #104,
#105) and the shared-utils work. The Playwright E2E suite (`e2e/`, 50 unique test cases,
local `next dev` and staging mirrors) now covers part of this: every item
marked `— E2E:` is asserted by it (see §18 for the full audit; the
original suite was verified on local and on staging, 2026-12-25,
`dev` at `cab9900`; the expansion and consolidation on
`feature/e2e-coverage-expansion` are verified per-file with a full-run
re-check before merge). Unmarked
items and items marked `E2E: partial` still need a human pass.

> Spec map: the suite was consolidated in PR #201 into 11 flow-test
> spec files (one `test()` per file; 16 local executions including
> setup/teardown). The `— E2E:` refs below point at those current
> specs; §18 preserves the pre-consolidation audit's prose and counts,
> but its bullet refs were remapped to the current specs like the rest.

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

- [ ] Staging URL opens; no console errors on first load. (Note: `NEXT_PUBLIC_*` values are inlined at build time —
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
- [ ] Test once in **light** and once in **dark** theme (§12). — E2E: partial (`e2e/spectator-flow.spec.ts` — chart themes untested)
- [ ] Note your **timezone**. Date-sensitive items (§11) behave differently
      west/east of UTC; record the offset used.
- [ ] Use recognisable test data everywhere: titles/comments prefixed
      `SMOKE-`, usernames chosen so search is unambiguous. Clean up after
      yourself (§17) so repeated runs stay meaningful.
- [ ] Prefer a desktop browser with push permission available for §12; use
      a second device/browser for live-spectator tests (§9) so both
      sessions are truly simultaneous.

## 1. Auth & routing — P0

Auth rules: no route is explicitly public; `/home`, `/workout`, `/profile`,
`/user`, `/post` require sign-in (each page calls `await auth.protect()`;
`src/proxy.ts` only does the early signed-in → `/profile` redirect and sets
`authorizedParties`).

- [x] **P0** Signed out: visiting `/` shows the welcome hero with Sign In. — E2E: `e2e/unauthenticated.spec.ts`
      No redirect loop.
- [ ] **P0** Signed out: directly opening `/home`, `/workout`, `/profile`, — E2E: partial (`e2e/unauthenticated.spec.ts` — `/home` asserts the sign-in target including `redirect_url` / Clerk accounts host; the other routes assert `pathname === "/sign-in"` only; post-sign-in landing unasserted)
      `/user/<anyone>`, `/post/<any>` each redirects to sign-in (Clerk),
      and after signing in lands somewhere sensible (not a 404).
- [x] **P0** Signed in: opening `/` redirects to `/profile`. — E2E: `e2e/signed-in.spec.ts`
- [ ] Signed in: refreshing `/home`, `/workout/live/<id>`, `/post/<id>` — E2E: partial (`e2e/signed-in.spec.ts` — `/home` refresh + no welcome flash; `e2e/live-workout.spec.ts` — live refresh restore; `/post/<id>` refresh still unasserted)
      keeps the session; no flash of the welcome page.
- [ ] Sign out (Settings → §12) returns to the welcome page; protected — E2E: partial (`e2e/spectator-flow.spec.ts` — redirect to welcome + `/home` → `/sign-in` after sign-out asserted; other protected routes unasserted)
      routes then redirect again.
- [ ] Sign back in as Account A; profile data is the same user as before — E2E: partial (`e2e/signed-in.spec.ts` — per-run profile-name check only)
      (no duplicate/blank user record).
- [x] Deep link: copy a `/post/<id>` URL from Account A, open it signed — E2E: `e2e/publish-social.spec.ts`
      in as Account B — post loads (public to members).
- [x] Deep link: copy `/user/<A-username>`; loads A's profile for B. — E2E: `e2e/signed-in.spec.ts`
- [x] Unknown paths do not require sign-in and do not crash. — E2E:
      `e2e/unauthenticated.spec.ts` (stays on the path signed out; 404 page
      expected, no auth redirect)
- [ ] Invalid `/post/<garbage-id>` and `/user/<nonexistent>` show a — E2E: pinned #157/#129 (`e2e/signed-in.spec.ts` — desired not-found state not yet implemented)
      not-found / empty state, not an infinite spinner or a crash.

## 2. Global chrome — P1

- [ ] Bottom navbar shows Home, Workout, Profile; tapping each navigates. — E2E: partial (`e2e/signed-in.spec.ts` — tapping Home/Workout/Profile asserted; single-visible-navbar counts asserted; banner presence itself still unasserted). Banner-gone-after-finish is covered by `e2e/publish-social.spec.ts`.
- [ ] **P0** While an active workout exists (start one, §8), the bottom — E2E: partial (`e2e/live-workout.spec.ts` — Resume + discard; banner gone after finish asserted in `e2e/publish-social.spec.ts`)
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
      C does not. Strip disappears when A finishes. — E2E: partial
      (`e2e/live.spec.ts` — follower strip entry + disappearance after finish
      covered; non-follower C needs a third account, still untested)
- [x] **P0** Scrolling the feed loads more pages (infinite scroll via — E2E: `e2e/feed.spec.ts`
      `loadMore`); no duplicates, no blank gap, newest first.
- [ ] Empty feed (fresh account, no followees, no posts): empty state,
      not a spinner forever.
- [ ] Post card shows author avatar/name, title, description, time, volume, — E2E: partial (`e2e/feed.spec.ts`, `e2e/publish-social.spec.ts` — heading/exercise text only)
      sets, exercise count, muscle split preview, like/comment counts.
- [ ] Tapping a post card opens the post detail (§4); tapping the author — E2E: partial (`e2e/publish-social.spec.ts` — card body only; author tap untested)
      opens their profile.
- [ ] Like/comment counts on the card match the detail page after §4 actions.
- [ ] **Known-bad check only:** if the feed silently renders an empty page
      when the query errors, record "known #114" — do not file a new bug.

## 4. Post detail — P1 (P0 for like/comment persistence)

- [ ] **P0** Like a post as B: count/avatar updates immediately — E2E: partial (`e2e/publish-social.spec.ts` — persistence/toggle/count only; like avatar and optimistic timing unasserted)
      (optimistic), persists after reload, and toggling again unlikes.
      Like your own post: works the same.
- [ ] **P0** Open comments via the count link / preview: drawer lists — E2E: partial (`e2e/publish-social.spec.ts` — drawer opens and posts; pre-existing author/text listing unasserted)
      existing comments with author + text.
- [ ] **P0** Post a comment as B; it appears for B and for A (realtime), — E2E: partial (`e2e/publish-social.spec.ts` — own comment visible; A-side realtime, author, post-comment mention popover and empty-while-searching untested)
      with correct author. Comment with a mention `@<username>`: popover
      suggests matching users while typing; selecting one inserts the
      mention; the list is **empty while searching** (not stale results
      from the previous keystroke) — hooks-fix watch spot.
- [ ] Comment with no `@`: no popover. Comment on a post with zero — E2E: partial (`e2e/publish-social.spec.ts` — zero-comment drawer opens; no-`@` popover absence and empty preview unasserted)
      comments: preview area is empty, drawer opens fine.
- [ ] **P0** Workout stats block: duration, volume (kg), set count match — E2E: partial (`e2e/publish-social.spec.ts` — volume and set count only; duration unasserted)
      what was entered live (§8). Bodyweight-exercise sets count volume
      using the workout's bodyweight (see §15 #136 caveat).
- [ ] Muscle split: percentages sum to ~100%, bars/labels match the — E2E: partial (`e2e/publish-social.spec.ts` — heading only)
      exercises, "show more" expands if present.
- [ ] Exercise details: each exercise lists its sets with type, reps,
      weight, superset colour; previous-workout note shows if set.
- [ ] Author's own post: delete affordance exists and asks for — E2E: partial (`e2e/publish-social.spec.ts` — cancel keeps + feed removal; detail/Profile removal unasserted)
      confirmation; cancelling keeps the post; confirming removes it from
      detail, Home and Profile. (If delete is not exposed, note N/A and
      check `workouts.remove` is simply unused in UI.)
- [x] Share button: enabled on devices with Web Share (mobile), disabled — E2E: `e2e/publish-social.spec.ts` (desktop disabled)
      (greyed, no crash) on desktop browsers without `navigator.share`.
- [ ] Post detail for a workout with a single exercise / zero finished — E2E: partial (single exercise everywhere; zero-finished-sets untested)
      sets does not crash.

## 5. Profile & follow — P0 for follow, P1 otherwise

- [ ] **P0** Own profile (`/profile`): name, avatar, bio/link/bodyweight — E2E: partial (`e2e/signed-in.spec.ts`, `e2e/spectator-flow.spec.ts` — name and empty state only)
      (if set), follower/following counts, Workouts list, Dashboard tiles.
- [ ] **P0** B views A's profile: Follow button present; Follow → counts — E2E: partial (`e2e/spectator-flow.spec.ts`, `e2e/feed.spec.ts` — button state only; follower/following counts unasserted)
      increment on both sides, button becomes Unfollow, A's workouts appear
      in B's Home (§3). Unfollow reverses all of it.
- [x] Followers / Followees lists open and list the right people; tapping — E2E: `e2e/spectator-flow.spec.ts`
      one navigates to their profile.
- [ ] Visitor view (B on A): no Edit affordance; Edit only on own profile. — E2E: partial (`e2e/spectator-flow.spec.ts` — visitor only; own-profile Edit affordance unasserted)
- [x] Dashboard tiles navigate: Muscles → statistics, Exercises → exercise — E2E: `e2e/spectator-flow.spec.ts`
      drawer, Bodyweight → measures, Calendar → calendar.
- [x] **P0** Edit profile: change bio, link and bodyweight, save; reload — — E2E: `e2e/spectator-flow.spec.ts` (bio, link, bodyweight + clear-stays-cleared), `e2e/stats-with-data.spec.ts` (bodyweight → measures)
      values persist. Clear a field and save: it stays cleared (not
      resurrected from a stale query — render-sync hooks-fix watch spot).
      Change bodyweight then check §11 measures reflects it.
- [x] Profile with no workouts shows "No workouts yet." empty state. — E2E: `e2e/spectator-flow.spec.ts`
- [ ] Profile share button behaves like §4 share.
- [ ] Opening another user's profile while a query is still loading shows
      a spinner, never the previous user's data.

## 6. Search & exercise library — P1

- [ ] **P0** Home → Search: type a username; matching users appear as you — E2E: partial (`e2e/spectator-flow.spec.ts` — full-username fill + "No users found." covered; typing-as-you-type, empty query and tap-to-profile untested)
      type; tapping one opens their profile; no results → "No users found."
      Empty query does not crash (lists everything or empty state — either
      is acceptable, record which).
- [x] Exercise drawer (from Profile dashboard, routine editor, live — E2E: `e2e/exercise-library.spec.ts`, `e2e/routine-flow.spec.ts`, `e2e/live.spec.ts`
      workout): builtin exercises load; typing filters by name; selecting
      one inserts it into the current context (§7/§8).
- [ ] Filters: muscle-group and equipment selects narrow the list; clearing — E2E: partial (`e2e/exercise-library.spec.ts` — separate filters only; combined filters untested)
      a filter restores the full list; combined filters work together.
- [ ] Custom exercises: create one (name, equipment, primary muscle group, — E2E: partial (`e2e/routine-flow.spec.ts`, `e2e/exercise-library.spec.ts` — name/equipment/primary/type only; secondary groups, bodyweight factor and validation untested)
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
- [ ] **P0** Create routine: title + add exercises (drawer), save → appears — E2E: partial (`e2e/routine-flow.spec.ts` — refresh-mid-draft local-storage untested)
      in the routines list. Refresh mid-draft: title/exercises survive
      (local-storage draft) — record result.
- [ ] Routine editor: add, remove, reorder (if supported), replace an — E2E: partial (`e2e/routine-flow.spec.ts` — add only; remove/reorder/replace untested; superset grouping covered by `e2e/routine-flow.spec.ts`, live pairing/ungrouping by `e2e/live-workout.spec.ts`)
      exercise, group exercises into a superset and ungroup them.
      Superset groups show consistent colours.
- [ ] **P1** Edit routine: open an existing routine, change title/add an — E2E: partial (`e2e/routine-flow.spec.ts` — title only; adding an exercise and refetch-mid-edit untested)
      exercise, save; reload — change persists. **Hooks-fix watch spot:**
      editing must not be overwritten by a refetch mid-edit; type a title
      change, wait, then save — saved title must be the typed one.
- [x] Delete routine: confirmation, then gone from the list. Deleting — E2E: `e2e/routine-flow.spec.ts`
      during an edit is not possible / does not corrupt state.
- [x] Start workout from a routine: live workout opens pre-loaded with the — E2E: `e2e/routine-flow.spec.ts` (order + superset grouping survives save + start)
      routine's exercises in order and supersets intact.
- [ ] Routine with zero exercises: save/start behaviour is explicit — E2E: partial (`e2e/routine-flow.spec.ts` — save validation only; starting an empty routine untested)
      (rejected with feedback or starts empty — record; a crash is FAIL).
- [ ] Under-construction items on `/workout` are visibly disabled / inert
      (not clickable into a dead page).
- [ ] Routine menu (per-routine actions) only offers actions valid for — E2E: partial (`e2e/routine-flow.spec.ts` — Edit/Remove exercised; action exclusivity unasserted)
      that routine (start / edit / delete).

## 8. Live workout — owner — P0

Highest-risk area for the hooks fixes. Use Account A; B watches in §9.

### Starting

- [x] Start empty, from a routine (§7), and via Quick Start. URL is — E2E: `e2e/routine-flow.spec.ts`, `e2e/live-workout.spec.ts`
      `/workout/live/<id>`; bottom banner appears (§2).
- [x] Starting a second workout while one is active: blocked or reuses the — E2E: `e2e/live-workout.spec.ts`
      existing one (record; creating two live workouts is FAIL).
- [ ] Live navbar shows elapsed timer ticking every second, total volume — E2E: partial (`e2e/live-workout.spec.ts` — volume (`300 kg`), `Duration` label and elapsed-seconds text asserted; per-second ticking still unasserted)
      and finished/total sets updating as you mark sets done.

### Set grid

- [ ] **P0** Enter reps and weight for a set; mark done. Header counters — E2E: partial (`e2e/live-workout.spec.ts` — counters only; volume and optimistic update unasserted)
      and volume update immediately (optimistic).
- [ ] Set type menu: Normal, Warm Up, Failure, Drop — each colours/labels — E2E: partial (`e2e/live-workout.spec.ts` — all four indicators covered; persistence after reload untested)
      the set distinctly and persists after reload.
- [ ] "Previous" column shows the last matching set from a prior workout
      for the same exercise; tapping it copies reps/weight/type. First-ever
      workout for an exercise: no previous, no crash. — E2E: partial
      (`e2e/live-workout.spec.ts` — show + copy reps/weight covered;
      first-ever `"-"` state asserted; copy of set _type_ untested)
- [ ] Add a set (count grows), remove a set (count shrinks). Removing the — E2E: partial (`e2e/live-workout.spec.ts` — removing a non-last set only)
      last set behaves sanely (no negative counts).
- [ ] **P0** Reps/weight edits commit on blur (DebouncedInput): type a — E2E: partial (`e2e/live-workout.spec.ts` — blur + reload persistence; mid-typing half-save untested)
      value, press Enter or tap elsewhere — value persists after reload.
      Mid-typing values must not half-save (e.g. "1" of "12").
- [x] Empty reps/weight cells save as empty, not as 0 or NaN. — E2E: `e2e/live-workout.spec.ts`
- [ ] Exercise menu: add exercise, remove exercise, replace exercise — E2E: partial (`e2e/live-workout.spec.ts` — remove/replace covered; bodyweight modal still untested)
      (preserves set structure where applicable), bodyweight modal
      (set/clear bodyweight for the workout — affects volume, §4).
- [ ] Exercise note: typing in the note field commits on blur and — E2E: partial (`e2e/live-workout.spec.ts` — blur + reload persistence; realtime-refetch overwrite untested)
      persists; it is not overwritten by a realtime refetch mid-typing
      (watch spot).
- [ ] Superset drawer: pair two exercises; both get the same superset
      colour/group; ungroup restores individual colours. **Known-bad
      check only:** a single-member group left behind after joining
      another group is known #113 — record, don't file. — E2E: partial
      (`e2e/live-workout.spec.ts` — pair/ungroup state covered; colour and
      #113 pin untested)
- [ ] Leaving the page mid-workout (navigate to Home) and returning via — E2E: partial (`e2e/live-workout.spec.ts` — Resume returns to the URL/table; sets/notes/supersets/timer unasserted)
      the bottom banner restores sets, notes, supersets and timer state.
- [ ] Refreshing mid-workout restores everything above. — E2E: partial (`e2e/live-workout.spec.ts` — values/done only; notes/supersets/timer unasserted)
- [ ] Two live views of the same workout (second tab) stay in sync. — E2E: partial (`e2e/live.spec.ts` — owner↔spectator only; same-user second tab untested)

## 9. Live workout — spectator — P1

- [x] As B (follower of A): live strip (§3) → A's live workout opens. — E2E: `e2e/live.spec.ts`
- [ ] Spectator sees the same set grid, timer, volume, supersets and — E2E: partial (`e2e/live.spec.ts` — grid values and done count only)
      notes, updating **live** as A edits in the other window.
- [ ] **P0** Spectator has no editing controls: no set inputs, no Finish — E2E: partial (`e2e/live.spec.ts` — inputs disabled/readonly and no Finish; exercise menus unasserted)
      button, no exercise menus. Attempting to edit is impossible, not
      just hidden-but-callable via obvious UI.
- [ ] Non-follower C opening A's live URL directly: blocked/empty (record — E2E: pinned #110 (`e2e/live.spec.ts` — read-only spectate view asserted; blocking policy undecided)
      expected policy; a crash or full edit access is FAIL).
- [ ] Spectator's view updates when A finishes (§10): strip disappears,
      workout becomes a normal post. — E2E: partial (`e2e/live.spec.ts` —
      strip disappearance covered; post appearance asserted by
      `e2e/publish-social.spec.ts` via Home, not from the live page)
- [ ] Spectator on the live page while A is idle: timer keeps ticking,
      no stale freeze.

## 10. Finish & publish — P0

- [x] **P0** Finish button is disabled until finished sets == total sets; — E2E: `e2e/live-workout.spec.ts`
      it enables exactly when the last set is marked done. (Finishing with
      undone sets must not be possible.)
- [ ] Finish opens a form: title, description, start/end times. Defaults — E2E: partial (`e2e/publish-social.spec.ts` — title default "Workout" and start/duration fields present; start≈start / end≈now timing unasserted)
      look sane (start ≈ workout start, end ≈ now).
- [ ] **Hooks-fix watch spot (known quirk #135):** the form's "now" is a
      mount-time snapshot — if you wait several minutes in the open form
      and save without touching the end time, the published end time may be
      stale by that wait. Record observed behaviour; do not file (known
      #135), but a crash or a wildly wrong duration (hours off) is FAIL.
- [ ] Finish-form description mentions (`@user`): popover suggests users — E2E: partial (`e2e/publish-social.spec.ts` — suggestion/select/keep; empty-while-loading unasserted)
      as you type, empty while loading, selection inserts the mention —
      same expectations as §4. Saving keeps the mention text.
- [ ] Publish: active workout cleared, bottom banner gone, live URL no — E2E: partial (`e2e/publish-social.spec.ts` — banner gone after publish covered; live-URL behaviour after publish untested)
      longer shows an editable workout, post appears in own Home and
      Profile, and (if B follows A) in B's Home.
- [ ] Published post's stats (§4) match the live totals at finish. — E2E: partial (`e2e/publish-social.spec.ts` — volume/sets only; duration unasserted)
- [x] Cancel/close the finish form: workout stays active and editable. — E2E: `e2e/live-workout.spec.ts`
- [ ] Changing start/end times in the form is reflected in the published
      post's duration.
- [ ] Abandoning: removing/discarding an active workout (if exposed) — E2E: partial (`e2e/helpers/ui.ts` — discard flows exercised; no-post-created unasserted)
      deletes it without creating a post.

## 11. Statistics, calendar, measures & sick leave — P1

### Statistics (`/profile/statistics`)

- [ ] After at least one published workout: muscle distribution renders — E2E: partial (`e2e/stats-with-data.spec.ts` — distribution tables + no-NaN covered; radar chart and muscle images unasserted)
      (bars/percentages), radar chart renders, muscle images load (static
      imports — no broken/blank images; watch spot for the image refactor).
- [ ] Numbers broadly agree with the workouts (e.g. a bench-only week
      shows chest/triceps dominant).
- [ ] Empty account (no workouts): empty/zero state, no NaN or blank chart — E2E: partial (`e2e/spectator-flow.spec.ts` — `Loading` gone only; NaN/zero state unasserted)
      (a NaN denominator is known #149 — record, don't file).
- [ ] **Known-bad check only:** lower-back volume double-counted (#149) —
      confirm and record, don't file.

### Calendar (`/profile/calendar`)

- [ ] Month view marks workout days; today is highlighted; navigating — E2E: partial (`e2e/stats-with-data.spec.ts` — current month renders with a published workout, empty-state gone; today highlight and month navigation untested)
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
      Y-axis weights are plausible. — E2E: partial (`e2e/stats-with-data.spec.ts` — bodyweight value appears in history; chart axes/points unasserted)
- [x] No measurements yet: empty state, no crash. — E2E: `e2e/spectator-flow.spec.ts`

### Sick leave (`/profile/(stats)/calendar/sick-leave`)

- [ ] Create a sick-leave range via the calendar navbar modal; it appears — E2E: partial (`e2e/spectator-flow.spec.ts` — single-day today only; invalid end-before-start untested)
      on the calendar. Invalid ranges (end before start) are rejected.
- [x] Delete a sick leave (confirmation); it disappears from the calendar. — E2E: `e2e/spectator-flow.spec.ts`
- [ ] **Known-bad check only:** west-of-UTC timezones may render the
      previous day (#133) — record your offset and what you saw; don't file.

## 12. Settings & notifications — P1

- [ ] Settings page: notification switch, theme switcher, Clerk account — E2E: partial (`e2e/spectator-flow.spec.ts` — Notifications / Appearance / Account details sections asserted; Clerk account UI open/cancel still unasserted, see below; sign out (§1) also covered here)
      details, sign out (§1).
- [ ] Theme: Light / Dark / System switches the whole app immediately and — E2E: partial (`e2e/spectator-flow.spec.ts` — Light/Dark persist; System follows OS light/dark covered; chart themes untested)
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
- [x] Sign out from Settings works (§1). — E2E: `e2e/spectator-flow.spec.ts`

## 13. Overlays, drawers & misc — P2

- [ ] Drawers (exercises, supersets, comments, exercise/set menus) open — E2E: partial (Escape/backdrop used in `e2e/publish-social.spec.ts`, `e2e/live-workout.spec.ts`; focus trapping untested)
      from the right, close via backdrop / close button / selecting an
      item where expected, and trap focus sensibly on mobile.
- [ ] Confirmation dialogs (delete routine/post, remove sick leave, — E2E: partial (Cancel/Confirm exercised in `e2e/routine-flow.spec.ts`, `e2e/publish-social.spec.ts`, `e2e/spectator-flow.spec.ts`; double-submit untested)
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
      workout muscle split, workout post, workout stats. — E2E: partial
      (`e2e/signed-in.spec.ts` — no page/console errors on Home, Profile,
      Workout, Statistics, Calendar, Measures; drawer open/close cycles
      still manual)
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

Historical audit, written before the #201 consolidation (see the spec
map note above): prose counts and project names pre-date the
consolidation, while the bullet refs point at the current specs.
Audit of this document against the `e2e/` suite
(50 unique test cases:
46 `test()` declarations + 4 route-loop iterations, expanding to 62
local project executions because `authenticated.spec.ts`,
`owner-live.spec.ts`, and `live-set-features.spec.ts` each match two
projects, plus setup/teardown; staging mirrors the same projects,
`workers: 1`, throwaway `+clerk_test` users, per-test data reset via
`signInAs`). The original 52-execution suite was verified 52/52 locally
and on staging (`jim-dev.husseintaher.eu`) on 2026-12-25 against `dev`
at `cab9900`; the expansion on `feature/e2e-coverage-expansion` added
14 tests (see below) and was verified per-file, with the full local run
and `pnpm verify` re-run before merge. A follow-up consolidation batch
on the same branch then merged cheap assertions into existing tests and
deleted four subset tests (settings-page sections, follow/unfollow
transitions, finish-form defaults + banner-gone, refresh-mid-workout) —
net coverage grew while the case count fell, because each deleted test
cost a full `signInAs` reset to re-prove what a longer test already
pins.

**Necessity verdict (re-audited with the expansion).** The consolidation
batch revised the "keep everything" call on cost grounds: a test whose
assertions are a strict subset of a longer test that already opens the
same surface is dropped and its assertions folded in, because each
`signInAs` wipes the shared Convex deployment and the sign-in is the
dominant cost of a run. What remains is kept because it pins a behaviour
a future feature could silently break (auth redirects, follow/feed
visibility, live edit gating, finish gating, routine start, sign-out,
share-disabled, empty states). The expansion only added tests whose
absence was a plausible silent-regression risk: supersets, set types,
previous-column copy, empty-cell persistence, stats/calendar/measures
with real data, the live strip, the console-error watch list, System
theme, search no-results, profile link/bodyweight clearing, finish-form
defaults, and exercise replace/remove. Deliberately **not** automated
(see "Deferred, on purpose" below): push delivery, mobile viewport,
slow network, third-user non-follower visibility, hook-order timing
races, and offline optimistic-revert behaviour — each is either
environment-bound, needs a third account, or cannot be asserted
deterministically in `next dev`.

31 items are now fully covered (ticked above, `— E2E:`); the rest are
partial (`— E2E: partial …`) or pinned known-bad behaviour (#157 + #129
on one checkbox, #110). Remaining gaps:

**Covered by the expansion**

- Supersets (§7/§8): live pair/ungroup (`e2e/live-workout.spec.ts`),
  routine grouping surviving save + start (`e2e/routine-flow.spec.ts`).
- Live strip (§3/§9): follower entry from the strip, disappearance
  after finish (`e2e/live.spec.ts`).
- Set types, previous-column show/copy, empty-cell persistence
  (`e2e/live-workout.spec.ts`); exercise replace/remove
  (`e2e/live-workout.spec.ts`); finish-form defaults + banner gone
  (`e2e/publish-social.spec.ts`).
- Statistics/calendar/measures with a published workout
  (`e2e/stats-with-data.spec.ts`); console/page-error watch list
  (`e2e/signed-in.spec.ts`); System theme (`e2e/spectator-flow.spec.ts`);
  search no-results, profile link/bodyweight + clear
  (`e2e/spectator-flow.spec.ts`); unknown-path non-redirect
  (`e2e/unauthenticated.spec.ts`).

**Covered by the consolidation batch**

- Redirect target (`/home` → `/sign-in`), bottom-nav tapping,
  single-visible-navbar counts, `/home` refresh without welcome flash,
  and protected-again after sign-out
  (`e2e/unauthenticated.spec.ts`, `e2e/signed-in.spec.ts`,
  `e2e/spectator-flow.spec.ts`).
- Follower/following counts; comment author; stats `Time` heading and
  a muscle-split percentage present (presence checks only, not values);
  combined search + equipment + muscle filters
  (`e2e/spectator-flow.spec.ts`, `e2e/publish-social.spec.ts`,
  `e2e/exercise-library.spec.ts`).
- Live navbar volume/timer presence, first-ever previous `"-"`,
  refresh restoring values/done state; spectator volume/timer presence
  and exercise-menu absence (`e2e/live-workout.spec.ts`,
  `e2e/live.spec.ts`).

**Partial — small assertions missing**

- §4: like avatar/optimistic timing; comment A-side realtime.
- §5: no-stale-data while a profile loads.
- §6: custom-exercise secondary groups, bodyweight factor, validation.
- §7: refresh-mid-draft; edit-routine add-exercise + refetch-mid-edit.
- §8: set-edit volume; blur mid-typing; note realtime overwrite;
  banner/refresh restore of notes/supersets/timer; bodyweight modal;
  same-user second-tab sync.
- §10: start/end timing values in the finish form; mention
  empty-while-loading; live-URL behaviour after publish; start/end
  duration in published post.
- §11: radar chart, muscle images, month/year navigation, bodyweight
  chart axes; sick-leave invalid range; #133/#134/#149 pins.
- §12: chart themes; Clerk account-details open/cancel.
- §13: focus trapping; confirmation double-submit.

**Deferred, on purpose (manual only — do not automate without a reason)**

- Push notifications (§12): needs a real push-capable browser, granted
  permission, and delivery observation; `next dev` + headless Chrome
  cannot assert delivery. Keep manual on staging.
- Mobile viewport / `navigator.share` enabled (§2/§4/§13): no
  mobile-sized project exists; adding one doubles every run for
  layout-only checks. Add a single mobile project only if a mobile
  regression is filed.
- Slow-network 3G (§13): timing-based assertions are flaky under
  `workers: 1` + shared backend; verify by hand with throttling.
- Non-follower live visibility (§3/§9, #110): needs a third throwaway
  account pair and a policy decision first (#110); automating against
  an undecided policy would pin the wrong behaviour.
- Hook-order / hydration timing races (§14): covered as well as
  deterministically possible by `e2e/signed-in.spec.ts`; repeated
  drawer open/close cycles remain manual.
- Offline optimistic-revert (§14): Convex retry semantics under a
  hard network cut are not deterministic in this harness.
