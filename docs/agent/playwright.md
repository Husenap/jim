# Playwright E2E

On-demand reference for the end-to-end suite in `e2e/` and for using the
Playwright MCP server interactively. Read before writing or debugging E2E
tests. Unit tests (`pnpm verify`) stay unit-only; E2E is a separate gate.

## Running

```sh
pnpm test:e2e                        # full suite (setup → projects → teardown)
pnpm exec playwright test --project=authenticated-owner e2e/owner.spec.ts
pnpm exec playwright test --project=live e2e/live.spec.ts
pnpm test:e2e:headed                  # watch it run in Chrome
pnpm test:e2e:debug                   # step through in the Playwright Inspector
pnpm test:e2e:ui                      # Playwright UI mode
pnpm test:e2e:staging                  # full suite against staging
pnpm test:e2e:staging:debug           # step through against staging
pnpm exec playwright test --project=staging-authenticated-owner e2e/owner.spec.ts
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
specs against the deployed non-production app at
`https://jim-dev.husseintaher.eu` (override with
`E2E_STAGING_BASE_URL`). Set `E2E_STAGING=1` (as `test:e2e:staging`
does) to skip starting a local dev server and point the shared
`setup` project at staging; `--project=staging-*` alone also selects
the mirrors but leaves an unused local dev server running. This
assumes staging shares the same Clerk/Convex instance as local dev,
so the per-test Convex resets still wipe the data the tests create;
if staging ever gets its own backend, the purge/reset helpers and
the Clerk keys need staging-specific values.

Projects (all `workers: 1`, serial — they share one Clerk/Convex
instance):

| Project                   | Covers                                                                                                                                                                                                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup` / `teardown`      | Ensure throwaway users exist; wipe their Convex data afterwards (accounts kept).                                                                                                                                                                                                                               |
| `unauthenticated`         | Welcome page, sign-in entry.                                                                                                                                                                                                                                                                                   |
| `authenticated-owner`     | `authenticated.spec.ts`, `authenticated-routing.spec.ts`, `owner.spec.ts`, `owner-live.spec.ts`, `routine-start.spec.ts`, `feed.spec.ts`, `post-detail.spec.ts`, `exercise-library.spec.ts`, `finish.spec.ts`, `supersets.spec.ts`, `live-set-features.spec.ts`, `stats-with-data.spec.ts`, `console.spec.ts`. |
| `authenticated-spectator` | `authenticated.spec.ts`, `spectator.spec.ts`, `profile-extras.spec.ts`, `settings-theme.spec.ts`, `signout.spec.ts`.                                                                                                                                                                                           |
| `live`                    | `live.spec.ts` — two browser contexts, realtime spectating.                                                                                                                                                                                                                                                    |
| `staging-*`               | Mirrors of the four projects above (`staging-unauthenticated`, `staging-authenticated-owner`, `staging-authenticated-spectator`, `staging-live`) against the staging URL.                                                                                                                                      |

Run one project at a time; do not run two Playwright invocations
concurrently against the shared deployment — they will purge each
other's test users.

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
on a restored session.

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

- `PageContainer` mounts navbars twice (invisible placeholder + fixed).
  Use `.last()` for navbar elements, or scope to the fixed one; `.first()`
  is the hidden placeholder.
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

## Sentry MCP (failure diagnosis)

The Sentry MCP server (`sentry mcp`, project-scoped in `opencode.jsonc`)
is available in this session and can look up errors on the `jim` project
(`find_projects` → slug `jim`). When a Playwright test fails — staging
or local — client-side exceptions and console errors captured by the app
usually landed in Sentry too, often with a stack trace and request
context the local `error-context.md` lacks. Reach for it before writing
a diag test:

- Search recent issues for the failing route/feature (e.g. `users:search`,
  `/home/search`) and read the stack — the exact throwing handler usually
  identifies the fix (cold-start auth races, query throws, etc.).
- Confirm a fix worked by checking no new matching issue appears after
  the re-run (mind the tunnel: events only arrive once the envelope POST
  is forwarded — see `src/app/AGENTS.md`).
- Note: AI-powered search tools need an `OPENAI_API_KEY` /
  `ANTHROPIC_API_KEY` / `OPENROUTER_API_KEY`; plain query-syntax search
  still works without one.
