# Playwright E2E

On-demand reference for the end-to-end suite in `e2e/` and for using the
Playwright MCP server interactively. Read before writing or debugging E2E
tests. Unit tests (`pnpm verify`) stay unit-only; E2E is a separate gate.

## Running

**When to run E2E (hard rule).** Never run staging E2E
(`pnpm test:e2e:staging`, `test:e2e:staging:debug`, or any
`--project=staging-*`) unless the user explicitly asks for that run.
Not after a push, not after a new deployment, not "just to check":
staging runs hit the deployed non-production app and burn Vercel
Fluid Active CPU (middleware + SSR) and CDN requests (static
assets), which are the dominant usage drivers on this Hobby
project. Local runs cost no Vercel CPU or CDN requests.

Local E2E is only for when it is genuinely needed — a change whose
browser-visible behaviour `pnpm verify` and `pnpm build` can't prove
(auth flows, realtime, routing, a UI flow a spec covers). Default to
those first. When running locally, use the narrowest scope that
covers the change: a single spec or project
(`--project=<project> e2e/<spec>.spec.ts`), not the full suite by
default — a full run takes several minutes and runs serially
(`workers: 1`). If the user asks for a staging run, follow
`docs/agent/workflow.md` step 8 (confirm the deployment is `READY`
first; never run against a stale build).

```sh
pnpm test:e2e                        # full suite (setup → projects → teardown)
pnpm exec playwright test --project=authenticated-owner e2e/live-workout.spec.ts
pnpm exec playwright test --project=live e2e/live.spec.ts
pnpm test:e2e:headed                  # watch it run in Chrome
pnpm test:e2e:debug                   # step through in the Playwright Inspector
pnpm test:e2e:ui                      # Playwright UI mode
pnpm test:e2e:staging                  # full suite against staging
pnpm test:e2e:staging:debug           # step through against staging
pnpm exec playwright test --project=staging-authenticated-owner e2e/live-workout.spec.ts
```

`--headed --debug` pauses at the first test in the Playwright Inspector
so you can step through and watch Chrome; narrow it to one test with
`pnpm exec playwright test --headed --debug --project=<project> <spec>`
(`--project=staging-*` plus `E2E_STAGING=1` for staging).

`playwright.config.ts` starts `pnpm dev` itself (`webServer`, reuses a
running server locally) and uses the system Google Chrome
(`channel: "chrome"`), not a downloaded Chromium. Tests run against the
**real** app on the shared non-production Clerk/Convex dev instance
(`.env.local`). There is no CI yet; a full run takes several minutes.

Staging runs use the `staging-*` project mirrors, which run the same
specs against the deployed non-production app (default URL and
`E2E_STAGING_BASE_URL` override live in `playwright.config.ts`). Set
`E2E_STAGING=1` (as `test:e2e:staging` does) to skip starting a local
dev server and point the shared `setup` project at staging;
`--project=staging-*` alone also selects the mirrors but leaves an
unused local dev server running. This assumes staging shares the same
Clerk/Convex instance as local dev, so the per-test Convex resets
still wipe the data the tests create; if staging ever gets its own
backend, the purge/reset helpers and the Clerk keys need
staging-specific values.

Projects are defined in `playwright.config.ts` (local projects plus
`staging-*` mirrors of them); read the config for which specs each
project runs rather than relying on a restated table here. The
owner/spectator projects (and their mirrors) share the
`ownerTestMatch`/`spectatorTestMatch` patterns; the other projects use
literal patterns. All run serially (`workers: 1`) because they share one
Clerk/Convex instance: `setup` ensures the throwaway users exist and
`teardown` wipes their Convex data (accounts kept). In flow terms:
`unauthenticated` covers welcome/404/protected-route redirects, the
owner projects cover workout/routine/feed/stats flows, the spectator
projects cover search/profile/follow/settings flows, and `live` covers
two-context realtime spectating.

**Flow tests, not one test per assertion:** each spec file is a single
test that signs in once per browser context and groups its scenarios
with `test.step`.
A test that only checks a subset of another flow is not useful — it
re-pays sign-in and asset downloads for no extra coverage. Keep a
spec as its own test only when it needs isolation a shared flow
cannot provide (e.g. `measures-bodyweight-dedupe.spec.ts`, which
publishes five back-dated workouts). When merging, preserve every
assertion and respect ordering premises (e.g. "first-ever workout
shows `-`" must run before any publish in the same flow), and clean
up between steps (discard active workouts) since a fresh `signInAs`
no longer wipes state between steps.

Run one project at a time; do not run two Playwright invocations
concurrently against the shared deployment — they will purge each
other's test users.

## Screenshot captures (before/after)

Permanent, local-only capture specs in the `shots` project
(`playwright.config.ts` — no staging mirror, and every spec
self-skips unless `SHOTS=1` and `E2E_STAGING` is unset):

| Spec                                 | Captures                                                                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| `e2e/shots.spec.ts`                  | 15 captures: 12 pages (welcome + 11 member-area), plus live, live-add-exercise, and a spectator user-profile; 390×844 only (mobile), minimally seeded (one published workout)                                                         |
| `e2e/rich-shots.spec.ts`             | 390×844 only, richly seeded: all three calendar ranges, measures bodyweight chart, saved routine card, create-routine with superset, search results, rich live workout, create-exercise form, filled finish/discard/comments overlays |
| `e2e/menu-shots.spec.ts`             | 390×844 only, bottom-sheet menus: live set-type and exercise, routine-editor exercise, routine hub                                                                                                                                    |
| `e2e/bodyweight-modal-shots.spec.ts` | 390×844 only, no-bodyweight live workout: warning triangle, Set Bodyweight modal via triangle and via exercise menu                                                                                                                   |
| `e2e/swipe-shots.spec.ts`            | 390×844 only, live workout: set table closed, mid-drag, Delete revealed, after delete (#28 swipe-to-delete)                                                                                                                           |     |

```sh
pnpm test:shots                       # light, all four specs
pnpm test:shots:dark                  # dark (SHOTS_DARK=1)
SHOTS=1 SHOTS_DIR=/tmp/opencode/shots/rich-my-light ./node_modules/.bin/playwright test e2e/rich-shots.spec.ts --project=shots
```

The specs share output filenames (e.g. `home-390.png`), so
running them into one `SHOTS_DIR` makes `shots.spec.ts` overwrite
the seeded `rich-shots.spec.ts` captures. Run each spec alone via
the direct `playwright` invocation above into its own `SHOTS_DIR`
(one per spec × theme) for PR evidence. `SHOTS_DIR` (default
`test-results/<spec>`) is set per run so before and after sets stay
separate. For a frontend PR: run on the unmodified `dev` checkout
for "before", then on the feature branch for "after", with
identical `SHOTS_DIR` basenames and themes; upload both as PR
attachments (never commit screenshots) and lay them out per
`docs/agent/workflow.md`. These specs only capture — they assert
nothing visual — so verify each capture by eye before uploading.

## Auth & cleanup (Option A)

Two throwaway users (`e2e/helpers/env.ts`), created via the Clerk
Backend API with `+clerk_test` emails (no email verification). The
usernames/emails carry a stable per-machine `E2E_HOST_ID` suffix — a
short UUID-derived hex string stored once in the gitignored
`.e2e-host-id` file by
`playwright.config.ts` (`e2e-owner-<id>`, `e2e-spectator-<id>`) —
always use `TEST_USERS.*.username` / `.email`, never hardcode bare
names. Display names stay `E2E Owner` / `E2E Spectator`. Setup uses
`ensureTestUser` (create only when missing; a taken username by a
different account fails loudly, telling you to delete
`.e2e-host-id`) plus `sweepStaleE2EUsers` for older/other-machine
pairs older than 1h; teardown only wipes this machine's pair's
Convex data (`resetTestUserData`) and keeps the accounts.
Sign in fresh per test
with `signInAs(page, user)` from `e2e/helpers/auth.ts`
(`clerk.signIn({ emailAddress })`) — **never** `storageState`: saved
sessions expire mid-run, and `clerk.signIn` throws "already signed in"
on a restored session. `signInAs` installs the cross-test asset
cache first (`e2e/helpers/asset-cache.ts`): a `page.route` handler
backed by a module-level Map keyed by URL, serving static content
(JS/CSS/fonts/images, `/_next/static`) from memory in later tests
instead of re-downloading from the CDN. Fresh contexts never share a
browser HTTP cache, so this is what keeps staging runs from adding
~10k CDN requests. Only 200 same-origin static responses are
cached, and only when the server marks them `immutable` or with a
positive `max-age`; documents, XHR/fetch (Clerk, Convex), and
cross-origin responses always pass through. Unauthenticated tests
install it directly via `installAssetCache(page)`.

**Dev-only console noise (not failures):** Next dev forwards browser
console to the terminal as `[WebServer] [browser]`, so E2E runs filter
known-benign noise in-page via `e2e/helpers/browser-noise.ts`
(`installConsoleNoiseFilter`, an `addInitScript` installed by
`signInAs`, `global.setup.ts`, the unauthenticated spec, and the steps in
`live-workout.spec.ts` / `signed-in.spec.ts` / `helpers/ui.ts` that trigger
pinned negative paths — patterns persist for the context lifetime, so
`removeConsoleNoisePatterns` drops them before any clean-console assertion): Clerk's "loaded with
development keys" warning, which fires on every page load because
local and staging both use a `pk_test_` instance (there is no
supported way to silence it in Clerk JS itself; the production remedy
is `pk_live_`/`sk_live_` keys in the hosting provider's production
env). The same filter also swallows the Convex server errors from
pinned negative-path tests (duplicate-workout rejection,
`/post/abc123` crash) when the triggering step installs it with the
matching signatures — the tests still assert the toast/error page.
Uncaught errors are caught first by a capture-phase `addEventListener("error")`
handler; the filter is also installed as accessor properties on `console.warn` /
`console.error` / `window.onerror` (the latter belt-and-braces), which also blocks Next dev's
`patchConsoleMethod` forwarder (it only patches data-descriptor
methods), so browser warnings no longer reach the terminal during
E2E runs at all; non-matching errors still do, and `page.on("console")`
listeners still see those (swallowed signatures return before the
native call, so no CDP console event is emitted for them either).
Real `pnpm dev` output is unaffected. The
`@react-aria` aria-label warnings were fixed by
labelling every HeroUI control (including the live navbar `Progress`
and the statistics `Table`); if one reappears, a control is missing
both `label` and `aria-label`.

Setup ensures each user exists (create only when missing) and waits
for the Convex user. Teardown wipes both users' Convex data but keeps
the accounts for the next run.

**Clerk FAPI teardown noise is suppressed:** `clerk.signIn`
registers a `browserContext.route()` interceptor for every
`https://<fapi>/v1/*` call that re-fetches each request, up to 4
attempts on any throw. When a test ends while clerk-js still has a
background FAPI call in flight (usually a `/tokens/convex` refresh),
Playwright closes the page/context and `route.fetch` rejects with
"Test ended" / "has been closed"; the interceptor cannot tell
teardown apart from a transient error and warns after exhausting
its retries. `e2e/helpers/clerk-noise.ts` (installed from
`helpers/auth.ts` and `global.setup.ts`) drops exactly those two
signatures and nothing else. If a `failed with status …` line
(429/502/503/504) or a `clerk.signIn` throw ever appears, that is a
real FAPI failure — investigate it.

**Per-test isolation (required):** `signInAs` first wipes the user's
Convex data via the internal `resetTestUserData` mutation (same
cascade as the purge, but the user record is kept, and follow edges
are cleared) — so a test never depends on what a previous test,
passed or failed, left behind. It throws rather than continuing
against stale state. Only the signing-in user's data is wiped, so a
test that needs both users must sign in as the data-creating user
first. Do not add cross-test state assumptions (e.g. "already
following", "post from previous test exists"); if a flow needs a
follow/post, create it inside the test.

Cleanup has two layers:

1. Tests clean up after themselves via the UI where possible (delete
   finished workout, delete routine, discard active workout).
2. Safety net: the internal-only `purgeTestUserData` mutation in
   `src/convex/users.ts` (cascades workouts/routines/exercises/etc.,
   decrements `immutableExercises` refcounts, then deletes the user),
   invoked via `convex run` from Node in
   `e2e/helpers/convex-purge.ts`. A bare user-doc delete cascades the
   edge rows but leaves refcounts inflated, so the purge is required
   for the sweep. Both purge and reset refuse non-`e2e-(owner|spectator)-`
   usernames. Note: `CONVEX_DEPLOYMENT` in
   `.env.local` has a trailing `# team: ...` comment — strip it before
   use (the purge helper already does).

Long lifecycle tests (finish, live) need `test.setTimeout(...)` well
above the 30s default — several 20–30s auto-waits stack up on a cold
dev server. Failures dump `test-results/*/error-context.md` (page
snapshot at failure) — read that first; it usually shows exactly which
step hung.

## Writing tests

Reuse `e2e/helpers/ui.ts` (`startEmptyWorkout`, `addExercise`,
`fillSetValue`/`setValue`, `toggleSetDone`, `openSetMenu`,
`openFinishDrawer`, `discardWorkout`, `selectNative`, `unique`).
Locator traps already hit — do not rediscover them:

- `PageContainer` mounts each navbar once (fixed, with a measured spacer
  in flow). No `.last()`/`.first()` disambiguation is needed for navbar
  elements.
- HeroUI `Select` popovers are unreliable: drive the hidden native
  `<select name="…">` via `selectNative`.
- Set tables render as `role="grid"`, not `table`; the first `row` is
  the header row; set inputs are `DebouncedInput` (commit on blur only).
- Icon-only buttons (like/comment/delete) have no accessible names:
  scope by the lucide SVG class, e.g.
  `button` filtered by `svg.lucide-thumbs-up`.
- The finish form's `Save` navigates to `/profile`; the profile-edit
  `Save` does not navigate at all. Routine confirm uses `router.back()`,
  so routine tests must enter via the hub "New Routine" link.
- 141 builtin exercises are seeded, with duplicate names — pick
  `.first()` after filtering by search text.
- Sick-leave picker bounds are both `now`, so only today is selectable
  (a single-day range needs two clicks on the same day).

Pin known-bad behaviour with `TODO:` comments instead of fixing it in
an E2E change (see `docs/staging-smoke-test.md` §15 and `docs/agent/plan.md`);
E2E tests assert what the app does today, and bugs are fixed separately.

## Playwright MCP (interactive verification)

The Playwright MCP server (`@playwright/mcp`, headless system Chrome,
isolated profile) is available in this session for interactive work —
exploring pages, inspecting accessibility snapshots, taking
screenshots, and verifying a new frontend feature looks right before
committing to a test. Use it for:

- Unauthenticated pages (welcome, routing, public chrome) and layout /
  visual checks after a UI change.
- Exploring an unfamiliar flow to learn real accessible names and
  structure before encoding them as a test.

Limits — it is **not** a substitute for the test suite:

- Its isolated browser has no Clerk test sign-in, so it cannot drive
  authenticated flows. Use a Playwright test with `signInAs` for those.
- It hits the same shared dev deployment; do not create real data
  with it. Authenticated verification belongs in `e2e/` with the
  throwaway users and their teardown.
- Do not run it concurrently with a `playwright test` run if the
  latter's timing matters; both compete for the dev server.
