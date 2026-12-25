# Jim — agent notes

Gym tracker. Single pnpm package — no monorepo, no CI, no tests, no lint script.
Stack: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Convex backend,
Clerk auth, HeroUI v2, Tailwind CSS v4, Sentry. Core idea: when a user starts an
active workout, their followers can watch it live, read-only, in realtime; finished
workouts appear in the home feed (followed people, or discovery mode: everyone).

## Layout

- `src/app/` — App Router. Route groups are URL-invisible: `(welcome-area)/` is only
  `/`; `(member-area)/` is everything else; `(routine)`, `(stats)`, `(categories)` are
  organizational only. `@/*` maps to `./src/*`.
- `src/components/` — feature folders; see "Frontend patterns" below. Feature-context
  providers are mounted per-page, never globally (the auth/theme `<Providers>` shell
  itself is in the root `layout.tsx`).
- `src/convex/` — Convex backend: `schema.ts`, one file per domain, `http.ts`,
  `migrations.ts`, `functions.ts` (custom function builders), `types.ts`.
- `src/utils/` — shared helpers; `src/utils/workout/` is shared by both frontend and Convex.
- `public/sw.js` — hand-written, push-only service worker. `design/` (PSD sources)
  is not app code. `README.md` has no setup docs.

## Commands & toolchain

```sh
pnpm install
pnpm dev      # NODE_OPTIONS='--trace-deprecation' next dev --turbopack
pnpm build    # next build --turbopack
pnpm start
pnpm exec convex dev   # separate process: syncs schema, regenerates _generated
pnpm typecheck         # tsc --noEmit
pnpm lint              # eslint . (flat config: eslint.config.mjs)
pnpm format            # prettier --write .
pnpm format:check      # prettier --check .
pnpm verify            # typecheck + lint + format:check
```

- Scripts: `dev`/`build`/`start` plus `typecheck`/`lint`/`format`/`format:check`/`verify`
  (no `test` script yet). There is no `convex` script — use `pnpm exec convex dev`.
  ESLint is flat config (`eslint.config.mjs`: `eslint-config-next/core-web-vitals`
  - `typescript` + `eslint-config-prettier`, ESLint 9 pinned; ESLint 10 trips
    peer warnings in the bundled plugins). Ignores mirror `tsconfig.json` plus
    `pnpm-lock.yaml` in `.prettierignore`.
- pnpm only, pinned via `"packageManager": "pnpm@11.3.0"` in `package.json` —
  `npm`/`yarn` break the lockfile. No `engines` pin; the only Node pin is Convex's
  `"nodeVersion": "22"` in `convex.json`. Don't hand-edit `pnpm-lock.yaml`
  (lockfile v9). `pnpm-workspace.yaml` has no `packages:` field — single package,
  not a workspace. pnpm 11 reads only auth/registry/TLS/proxy settings from
  `.npmrc` (there is none); hoisting/build approvals live in
  `pnpm-workspace.yaml`.
- `pnpm-workspace.yaml` `allowBuilds` (`@clerk/shared`, `@heroui/shared-utils`,
  `@sentry/cli`, `@tailwindcss/oxide`, `esbuild`, `sharp`) and
  `publicHoistPattern` (`*@heroui/*`, needed for `tsc` to resolve
  `@heroui/react-utils`/`@heroui/use-disclosure`) are deliberate — don't drop
  entries.
- Dual TypeScript compilers: Convex uses `tsgo` (`convex.json`
  `"typescriptCompiler": "tsgo"`, supplied by `@typescript/native-preview`, which lives
  in `dependencies`, not `devDependencies`) while Next/`tsc` use classic
  `typescript@^5.7.2`. This split is Convex codegen/tooling, not a deliberate
  choice — before removing or swapping either, check what the current Convex still
  requires. Same for the exact (non-caret) pins, which are ~1 year old and queued
  for an upgrade to latest: `react`/`react-dom`/`@types/react-dom` 19.2.3,
  `@sentry/nextjs` 10.20.0, `@typescript/native-preview`
  7.0.0-dev.20251230.1, `import-in-the-middle` 1.15.0, `require-in-the-middle` 7.5.2,
  `postcss` 8.4.49.
- `tsconfig.json` is strict, `noEmit`, `moduleResolution: "node"` (not `bundler`),
  with Convex-required `target: ESNext` and `webworker` in `lib`, and no
  `noUncheckedIndexedAccess`. It _includes_ `next-env.d.ts` (gitignored, not excluded)
  and excludes only `node_modules`, `public/sw.js`, and `src/convex/_generated/**`.
- `.prettierrc` has only the Tailwind plugin, no options. Verification order:
  `convex dev` (if backend changed) → `pnpm verify` (typecheck + lint +
  format:check) → `pnpm build`. If `pnpm` aborts on a modules-dir purge prompt
  in a non-TTY shell (only when `node_modules` settings changed), use
  `CI=true pnpm …` or run the local binaries directly
  (`./node_modules/.bin/tsc`, `eslint`, `prettier`).
- Don't remove dependencies based on a plain import grep: HeroUI/Nivo pull in
  `@radix-ui/*`, `@react-types/*`, `@nivo/core`, `clsx`, `tailwind-merge` etc. as
  peers/transitives, and `convex-helpers` is used via subpaths
  (`/server/customFunctions`, `/react`, `/migrations`). Zero-import suspects to verify
  with a dependency checker before touching: `immer`, `use-immer`, `autoprefixer`,
  `class-variance-authority`, `tailwindcss-animate`, the direct `@radix-ui/*` packages.

## Branching & deployment flow

- Work on a `feature/<feature>` branch and test it locally (verification order
  above). Do not develop directly on `dev` or `main`.
- Agents may create and push `feature/<feature>` branches only. **Never merge
  into `dev` or `main` locally, and never push directly to `dev` or `main`.**
  Local `git merge` into `dev`/`main` is forbidden, even when locally
  verified — merges go through pull requests only. An agent may create and
  merge PRs via the Forgejo API only when the user explicitly instructs it
  to (see "Forgejo API" below); otherwise the user merges in the hosting
  interface.
- **Never merge `dev` into `main` — failsafe, no exceptions.** Not locally,
  and not via the Forgejo API (`POST .../pulls/{index}/merge`), even when
  explicitly asked and even when staging has passed. The `dev` → `main`
  promotion PR may be opened by an agent, but merging it is human-only:
  if asked to do it, stop and tell the user to merge it in the hosting
  interface themselves.
- Flow: `feature/<feature>` → PR → `dev` → tested in the staging
  (non-production) environment → PR → `main` → deployed to prod.
  There is no CI, so testing is manual — local checks plus staging, no
  automated gate on merge.
- Local `dev`/`main` checkouts may be fetched and fast-forwarded
  (`git pull --ff-only`), but never merged into, rebased onto, or force-pushed.

## Forgejo API

- API paths are relative to the instance's `/api/v1` (e.g.
  `repos/{owner}/{repo}/pulls`, `.../pulls/{index}/merge`,
  `.../issues`, `.../issues/{index}`). Instance, repo, and credentials
  live in a machine-local, untracked store at
  `~/.config/opencode/forgejo-jim/` (`forgejo.env` mode `0600`, plus a
  local-only `forgejo.md` reference — read that first for Forgejo work).
  Source `forgejo.env` in-process only and unset the variables
  afterwards; never commit, log, print, or store the token in the repo
  or in scratch files. Least privilege: `write:repository` for PR
  create/merge, `write:issue` for issues. If the store is missing or an
  API call returns 401/403, stop and ask the user to refresh the token.
- Creating PRs via the API is fine when tasked: feature PRs use `base: dev`;
  the `dev` → `main` promotion PR is opened only after staging passes.
  Put `Closes #<issue>` in the PR body only when the PR actually resolves
  that issue (Forgejo closes it on merge); never invent issue links.
- Merging via the API (`POST .../pulls/{index}/merge`) is allowed only on
  explicit user instruction, never autonomously — and **never** for a PR
  with `base: main` (the `dev` → `main` promotion; see the failsafe rule
  above). Merge one PR at a time in the agreed order, verify each PR's
  state/mergeability before merging it, and stop on any error or conflict
  instead of forcing it.
- Issues may be created/closed via the API when tasked; close only issues
  that are actually resolved.

## External documentation (llms.txt)

Checked 2026-12-24. Fetch these before writing code against a library; prefer the
installed version's docs over the latest. (`.continue/` was removed — this replaces
its `architecture.md` link list.)

- Next.js 16: `https://nextjs.org/llms.txt` — versioned docs live under
  `/docs/{version}/…`; use the installed major, not the latest.
- Convex `^1.31.2`: `https://www.convex.dev/llms.txt` (coding guidelines) and
  `https://docs.convex.dev/llms.txt` (index linking Markdown twins). Its guidance
  recommends `returns:` validators — this repo deliberately omits them (see
  "Functions & auth"); don't copy that pattern blindly.
- HeroUI: installed `@heroui/react ^2.8.5` is **v2**. The v2 site
  (`https://v2.heroui.com/`) has **no** `llms.txt` (404). The `llms.txt` at
  `https://heroui.com/llms.txt` and `https://heroui.com/react/llms.txt` (plus
  `llms-full.txt` variants) are **v3 only** — a breaking rewrite. Do not use them
  for current code; use the v2 docs site directly. Use the v3 `llms.txt` (its
  `/migration` index) only when upgrading. Upgrade resources (v3):
  `https://heroui.com/en/docs/react/getting-started/llms-txt` and
  `https://heroui.com/en/docs/react/getting-started/agent-skills` (agent skill
  install, incl. `.opencode/skills/`).
- Convex Ents `^0.16.0`: **no `llms.txt`** (`labs.convex.dev/convex-ents/llms.txt`
  and the labs root both 404; no repo-root copy either). Use
  `https://labs.convex.dev/convex-ents` directly; its pages are the MDX sources in
  `get-convex/convex-ents` (`docs/pages/`).
- Tailwind CSS `^4.1.14`: **no official `llms.txt`** (`tailwindcss.com/llms.txt`
  404; maintainers declined to add one). Use `https://tailwindcss.com/docs`
  directly; third-party `llms.txt` gists/MCPs may be stale.
- Re-check for a new `llms.txt` on a major version bump or if a 404 above is
  surprising.

## Convex gotchas

### Schema & ents

- Never edit `src/convex/_generated/**` — generated by `convex dev`; its runtime `api`
  is untyped (`anyApi`), typing exists only in `api.d.ts`.
- Schema uses `convex-ents` (`defineEntSchema`/`defineEnt`, `entDefinitions` from
  `getEntDefinitions`). Ten tables: `users`, `routines`, `exercises`,
  `immutableExercises`, `workouts`, `activeWorkouts`, `pastExerciseSets`, `comments`,
  `sickLeaves`, and `migrations` (the only plain `defineEntFromTable` table).
  Function modules are not tables: `measurements` and `pushNotifications` have no tables.
- Edge fields are invisible in field lists — `ownerId`, `userId`, `authorId`,
  `workoutId`, `likersId`, `likedWorkoutsId` exist only inside edge definitions, and
  bare `.edge("user")` / `{ ref: true }` shorthands imply the field name by library
  inference. `users.followers` declares `inverse: "followees"` — there is no explicit
  `followees` edge declaration (the reverse edge is inferred from `inverse` and used
  as `.edge("followees")` in code). Only `exercises.user` is `optional: true`; singular vs plural
  `.edge`/`.edges` tracks cardinality except `users.activeWorkout` (singular) vs
  `users.sickLeaves` (plural).
- Indexes are sparse and non-unique: `users.externalId`/`username`,
  `immutableExercises.exercise`, `workouts.by_start_time`,
  `pastExerciseSets.by_user_exercise`. No _declared_ indexes on owner edges, `routines`,
  `exercises`, `activeWorkouts`, `comments`, or `sickLeaves`; duplicate usernames are
  schema-legal. Search indexes exist only on `users` (`search_username`, `search_name`).
  The only field default is `pushSubscriptions: []`.
- Two parallel exercise systems: `routines.exercises` is `v.array(v.id("exercises"))`,
  while `ExerciseSetValidator.exercise` is `v.id("immutableExercises")` (reused by
  `workouts`, `activeWorkouts`, `pastExerciseSets`). `immutableExercises.exercise`
  stores the whole `ExerciseFieldsValidator` object plus a `refCount`, indexed on that
  entire embedded object. `pastExerciseSets` spreads `ExerciseSetValidator.fields`
  onto the document instead of nesting arrays like `workouts`/`activeWorkouts`.
  `routines.exercisesData` is a parallel array with no validator tying its length or
  order to `exercises` — a shorter array silently yields `undefined` supersets.
  `SetDataValidator.reps`/`weight` are optional, `done` is required.
- Enums live as exported `*Validator`s in `schema.ts` and are reused in function args
  and frontend selects (`*Validator.members`). `EquipmentValidator` and
  `MuscleGroupValidator` end in `"other"`; `ExerciseTypeValidator` and
  `SetTypeValidator` have no `"other"`.
- `schema.ts` ↔ `types.ts` ↔ `functions.ts` form a circular import that is type-only
  in practice; none of the imports is marked `import type`.

### Functions & auth

- Import `query`/`mutation`/`internalQuery`/`internalMutation` from
  `@/convex/functions`, **not** `@/convex/_generated/server`. They wrap convex-ents +
  convex-helpers and inject `ctx.table` (with `db: undefined` set explicitly in all
  four builders). Use `ctx.table("…").get/getX/.edge()/.edgeX()` — never `ctx.db`.
  Exceptions using `_generated/server` directly: `actions.ts` (`"use node"`,
  `internalAction`), `http.ts` (`httpAction`), `migrations.ts` (`makeMigration`).
  `functions.ts` exports no action/HTTP builders.
- Function shape is always `export const name = query|mutation({ args: { …v.* }, handler })`
  — no `returns:` validators, no `v.minValue`/`v.maxValue`/length checks anywhere in
  the backend. Validate indices, ranges, and lengths in the handler, not just in forms.
- Auth comes from `ctx.auth.getUserIdentity()`, resolved via `getCurrentUser` /
  `getCurrentUserOrThrow` in `users.ts` (identity `subject` → `users.externalId`).
  `getCurrentUser` swallows _all_ errors and returns `null`; `getCurrentUserOrThrow`
  is typed against `QueryCtx` only yet is called from mutations. `userByUsername`
  swallows misses to `null`; `userByExternalId` is private and uses throwing `getX`.
  `internalQuery` and `EntWriter` are exported but unused. Most mutations throw
  via `getCurrentUserOrThrow` (masked as an empty page only for `paginatedWorkouts`);
  null-tolerant callers (`users.current`, `isFollower`/`isFollowee`,
  `activeWorkouts.current`/`followees`, `routines.custom`, `exercises.custom`)
  return `undefined`/`false`/`null`/`[]`.
- Ownership-guard style varies: many mutations `throw new Error("You're not the owner!")`,
  others silently return, and several queries do no auth check at all. `proxy.ts`
  protects only Next routes — Convex functions are directly callable. Live
  spectating is intentional: `activeWorkouts.get`/`exercises` have no auth check
  by design so followers can watch a live workout read-only in realtime — but the
  handlers don't distinguish follower vs anonymous/non-follower callers, and
  `exercises` also returns the owner's previous sets via `pastExerciseSets`.
  Other no-auth-check reads: `workouts.get`/`details`, `users.byUsername`/`followers`/
  `followees`, `exercises.builtin`. Write-side gaps (not the live reads):
  `activeWorkouts.create` doesn't verify `routine.ownerId`; `addExercise` /
  `replaceExercise` accept any `exerciseId` (including other users' private
  exercises); `routines.create`/`update` accept arbitrary exercise ids with no
  existence or length checks.
  `workouts.create` uses non-throwing `getCurrentUser` and relies on the ownership
  comparison throwing before it dereferences `user._id` — fragile, don't reorder.
  The write-side chain runs end-to-end: `routines.create`/`update` (no existence or
  ownership checks) → `activeWorkouts.create` (any routine id) →
  `addExercise`/`replaceExercise` → `createOrTake` (existence-only), so any
  user's custom exercise can be snapshotted into another user's workout.
- Only `workouts.paginatedWorkouts` is paginated and only `users.search` is bounded
  (`.take(15)` ×2 for a non-empty query; an empty query returns all followees).
  Every other query loads all rows (e.g. `measurements.*` iterates
  every workout and does a `getX` per exercise; `setsPerMuscle` counts
  `sets.length` with no `done` filter in the query and throws the whole query if
  one `immutableExercises` doc is gone). Don't add another unbounded `.docs()`/
  `edge()` query without a limit or pagination.
  `paginatedWorkouts`'s handler swallows all errors and returns
  `{ page: [], isDone: false, continueCursor: "" }` (cursor never advances, so
  `status` stays `CanLoadMore`). The feed's `isLoading` toggle remounts `InView`,
  which re-fires `onChange` and calls `loadMore(5)` against the same empty page
  forever. Check it first when a feed renders empty or stuck. An explicit `userId`
  wins over `discovery`; the default feed is followees _plus the requester_
  (`followees.push(user._id)`), while `discovery` is unfiltered — _all_ users'
  workouts, not followees-plus-discovery.
- `workouts.extractWorkoutData` is all-or-nothing: any missing `immutableExercises`
  doc or comment author makes `getX` throw and fails the whole `details` query or
  `paginatedWorkouts` page (which then hits the silent empty-page catch).
- Read shapes are inconsistent: `routines.get` returns `.doc()`ed exercises while
  `routines.custom` returns raw `Ent` spreads with an un-awaited thenable
  `PromiseArray`; `exercises.builtin`/`custom` return raw query/edge thenables, not
  `.docs()`. Don't assume `Doc` shapes or awaited arrays from these.
- `activeWorkouts.*` handlers index `exercises[exerciseIndex]` / `.sets` with no
  bounds checks — out-of-range or negative indices throw unhandled TypeErrors.
- `src/utils/auth.ts` (`getAuthToken`, requesting a `convex` token template)
  is dead code with no importers — auth actually flows through
  `ConvexProviderWithClerk`, which configures no such template. Don't build
  new patterns on it.

### Domain invariants

- `immutableExercises` is refcounted: use the plain helpers `createOrTake` /
  `removeOrReturn` in `immutableExercises.ts`. `workouts.create` deliberately does
  **not** decrement when deleting the source `activeWorkout` (the snapshot transfers).
  `pastExerciseSets` rows reference the same immutable ids but are never counted in
  `refCount` (its only read is `activeWorkouts.exercises` returning the latest
  row's `{sets, note}` as `previous`). Deleting later does decrement:
  `activeWorkouts.remove` decrements every exercise, and `workouts.remove`
  decrements on finished-workout deletion. `replaceExercise` increments before
  decrementing — only Convex's transaction abort saves it from leaking a
  refcount on failure.
- Superset cleanup has two `removeSupersetIfSingle` copies (server in
  `activeWorkouts.ts`, local in `routine-exercise-menu.tsx`) that are identical
  except for their receiver; the active-workout path has no local cleanup and
  only delegates to the server. A fix in one copy doesn't propagate. Shared
  flaws: joining another group never cleans the mover's old group (a 2-member
  group can be left single), and `withIndex === exerciseIndex` on an
  unsupersetted exercise creates a self-group. The optimistic `removeExercise`
  only splices, so a sole survivor keeps its superset until the server refetch.

- `measurements` has no table: three queries in `measurements.ts`, all
  `getCurrentUserOrThrow` on the caller's own finished workouts via
  `edgeX("workouts")` only. `dates` → `startTime`s for the calendar; `bodyweight`
  → `{ date, bodyweight }` for the Measures chart (`undefined` filtered
  client-side); `setsPerMuscle` → per exercise, `muscleGroups` via a `getX` on
  `immutableExercises` plus `numSets = sets.length` (no `done` filter in the
  query) for Statistics. All three are unbounded and unordered (see above).

### Push notifications & webhook

- Mutations call the `sendNotification` helper (`notifications.ts`) →
  `ctx.scheduler.runAfter(delayMs ?? 0, internal.actions.sendNotification)` →
  `web-push` in `actions.ts` (`"use node"`). All current callers omit `delayMs`
  (delay is always 0) and enrich each subscription with `userId` before scheduling;
  the list is snapshotted at schedule time, so unsubscribing before the action runs
  doesn't prevent delivery, and the extra `userId` field rides inside the object
  passed to `web-push`. Only HTTP 410 cleans up subscriptions (via an un-awaited
  `ctx.runMutation`); other send errors are swallowed. `pushNotifications.subscribe`
  has no dedup and growth is unbounded; subscription data is `v.any() as
Validator<PushSubscription>` everywhere (schema, `pushNotifications.ts` ×3,
  `actions.ts` — 5 sites), so malformed entries crash
  `unsubscribe`/`removeInvalidSubscription`.
  `sendNotification`'s `runAfter` handle is awaited and discarded by every caller,
  so scheduled jobs can't be recalled. `toggleFollow` has no self-follow guard
  (it can follow itself and notify itself; `addComment`/`toggleLike` only notify
  when acting on another user's workout) and is the only producer that silently
  returns when unauthenticated. SW registration only happens on the settings
  page, so the `no-cache` header only helps clients that visit Settings after a
  deploy. Client order is asymmetric: subscribe is browser-first then server
  (a server failure leaves the browser subscribed with nothing stored), while
  unsubscribe is server-first then browser (a browser failure leaves the UI on
  with nothing stored); registration is un-awaited and `getRegistration()` is
  singular, so a subscribed device can render “Enable” on first mount. Every
  producer `await`s `sendNotification` inside the mutation, so a `runAfter`
  throw rolls back the follow/comment/like/workout itself.
- Push client/server edge cases: the service-worker hook has no `try`/`catch` and
  no `Notification.permission` pre-check, so subscribe failures become unhandled
  rejections with nothing surfaced; it reads state only from `pushManager`, so
  server-side wipes (e.g. a `user.updated` upsert) are invisible to the UI. The
  `userId` enrichment is load-bearing only for 410 cleanup — omit it and the
  un-awaited cleanup calls `getX(undefined)`. The frontend subscribes with
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY` while delivery reads non-prefixed
  `VAPID_PRIVATE_KEY`/`VAPID_PUBLIC_KEY` from the Convex env; a missing or
  mismatched backend key fails silently (the action catches only 410, no logging).
- Clerk webhook: `POST /clerk-users-webhook` in `http.ts` (svix-verified); handles
  only `user.created`/`user.updated`/`user.deleted` (others are `console.log`-ignored).
  `new Webhook(...)` is constructed _outside_ the `try`, so a missing secret throws
  a 500 (a missing header goes through `verify`, is caught, and returns 400);
  there is no idempotency/dedup and a
  `runMutation` throw propagates for Clerk to retry. `upsertFromClerk` trusts Clerk
  (`v.any() as Validator<UserJSON>`), resets `pushSubscriptions: []` on **every**
  upsert, and its catch-all falls back to `insert` on _any_ error, not just a missing
  row. `deleteFromClerk`'s `null` branch is effectively dead — `getX` throws on
  unknown users instead of being idempotent, and it deletes only the user row,
  leaving orphaned workouts/comments whose `getX` lookups then throw. First-query
  race: Clerk issues a session before the webhook upsert lands, so `getCurrentUser`
  returns `null` and non-throwing callers silently return empty while mutations
  in that window are lost or throw (reactive queries self-heal once it lands).

### Migrations

- Migrations live in `migrations.ts` via `makeMigration` (one live:
  `addEndTimeToWorkouts`, which unconditionally sets `endTime` to `_creationTime`;
  two muscle-group migrations are commented out and reference removed fields — don't
  resurrect without checking the schema). Nothing executes them on deploy; run
  manually. `migrations` is the only plain table.

## Auth & routing

- `src/proxy.ts` (Next 16 name, not `middleware.ts`): `clerkMiddleware`. Protected:
  `/home`, `/workout`, `/profile`, `/user`, `/post`. Only `/monitoring(.*)` is public
  (Sentry tunnel — keep it public; the proxy returns before any auth/redirect for it).
  Signed-in users hitting any unprotected route are redirected to `/profile` (only
  `pathname` is overwritten, so the query string survives), so `/` is effectively
  signed-out-only. A new member-area route must be added to the protected matcher or
  signed-out users can reach it while signed-in users are bounced away. The matcher
  always runs for `/api|trpc`, so a signed-in `fetch` to `/api/*` receives a redirect
  to `/profile`, not JSON; `.json` files are _not_ excluded from the matcher
  (`js(?!on)` lookahead).
- Provider order in `src/app/providers.tsx` — preserve it: `ThemeProvider`
  (next-themes, `attribute="class"`, system, `scriptProps={{ "data-cfasync": "false" }}`)
  → `ThemeWrappedProviders` (calls `useTheme()`, must sit inside `ThemeProvider`;
  passes Clerk `appearance.baseTheme: dark` only when `resolvedTheme == "dark"`,
  loose `==`) → `HeroUIProvider` (`locale="en-GB"`, `className="h-full min-h-full"`)
  → `ToastProvider` (direct child of `HeroUIProvider`, outside auth/Convex) →
  `ClerkProvider` (`@clerk/clerk-react`) → `ConvexProviderWithClerk` (Clerk
  `useAuth`). The `ConvexReactClient` is a module-level singleton built from
  `NEXT_PUBLIC_CONVEX_URL as string` with no fallback — a missing env var crashes at
  import time. No `SignedIn`/`SignedOut` components anywhere — gating is in `proxy.ts`.
- Clerk SDK split: client uses `@clerk/clerk-react`; server uses
  `@clerk/nextjs/server` (`proxy.ts`, `utils/auth.ts`); the settings page uses
  `@clerk/nextjs` (`useClerk`/`UserProfile`); `@clerk/backend` is type-only in
  Convex; `@clerk/themes` provides the dark `baseTheme` in `providers.tsx`.
  The Convex auth config has a single provider with `applicationID: "convex"` and
  `domain` from `process.env.CLERK_JWT_ISSUER_DOMAIN` with no fallback.

## Frontend patterns

### Data fetching & mutations

- Almost everything is a client component: no Server Actions, no `fetch()`, no RSC
  data fetching — all data comes from Convex hooks. Absence of `"use client"` does
  **not** mean server component; ~50 subcomponents inherit client-ness from a parent
  page. Only true server files: `src/app/layout.tsx` (the only file with
  `metadata`/`viewport`), `(welcome-area)/page.tsx`, `manifest.ts`, `heroui.ts`.
  No `loading.tsx`/`error.tsx`/`not-found.tsx` exist. One stray `"use server"` sits on
  `profile/page.tsx` (async, no `await`, no server actions) — treat it as a server
  shell; don't add hooks there.
- Dynamic routes use the Next 16 pattern: `params: Promise<{ …: Id<"…"> }>` +
  `use(params)`. Note `user/[username]` types `username` as `Id<"users">` despite
  it being a username string — hrefs always use the username string, mutations/queries
  key by `_id`.
- Data fetching: pages/components prefer `useQueryWithStatus`
  (`src/utils/use-query-with-status.ts`, `makeUseQueryWithStatus(useQueries)`)
  with the idiom `{isPending && <FullscreenSpinner/>}` + `{isSuccess && …}`.
  Plain `useQuery` appears only inside feature hooks (and `home/search/page.tsx`);
  hooks are called unconditionally with possibly-`undefined` args — don't guard them.
  Context hooks use raw `useQuery`, so consumers must distinguish `undefined`
  (loading) from `null` (not found) themselves — only `live.tsx` and
  `post-details.tsx` do. `isOwner` is `false` while loading, so `isVisitor` /
  `isSpectate` read `true` (a pending `users.current` renders `live.tsx`
  read-only); the server still throws on non-owners. `activeWorkouts.exercises`
  returns `[]` (not `null`) when missing, so `live.tsx` renders an empty list
  while loading. `isError` is handled in exactly one place
  (`edit-routine/[routineId]/page.tsx`); most consumers render blank on error.
  `profile/edit` renders `{isSuccess}` as a bare boolean (no-op) and renders its
  form unguarded; `WorkoutForm.onSave` awaits `createWorkout` with no `try/catch`,
  leaving the drawer open silently on throw.
  The only pagination is `usePaginatedQuery` in `workout-feed.tsx` (`initialNumItems: 5`)
  with `react-intersection-observer` `InView` + `loadMore`.
- Context hooks collapse raw `useQuery` results into a `useMemo`'d object, so no
  `isPending`/`isError` survives into the context. `use-profile.ts` coerces loading
  with `?? false` (follow flags) and `?? []` (followers/followees), and
  `workouts.get` returns `[]` for a missing user too — "no workouts" and "unknown
  user" are indistinguishable. `home/search/page.tsx` mirrors its raw query into
  `useState` via `useEffect` that only writes truthy results, so after the first
  success `users` is never `undefined` again and the spinner never reappears for
  later loading/error states.
- Mutations: `useMutation` from `convex/react`, usually fire-and-forget with no
  `await`/`try`/`catch`. Only two call sites use `addToast({ color: "danger" })` on
  failure (`workout/page.tsx`, `routine-editor.tsx`). Optimistic updates via
  `.withOptimisticUpdate(localStore…)` exist in only three places and must match the
  exact query + args — `use-active-workout.ts`'s `removeExercise`/`setBodyweight`
  deliberately translate mutation `{workoutId}` to query `{id: workoutId}` in the
  updater (correct re-keying; `if (exercises)` guards silently skip the patch on a
  cache miss). `use-post.ts`'s `toggleLike` branches on `queriedWorkoutDetails`
  truthiness, not the args: a `null` `details` result falls through to the
  `paginatedWorkouts` branch and silently no-ops, and `if (!currentUser) return`
  skips the patch while `users.current` loads. `removeWorkout` filters only
  `paginatedWorkouts` caches, not `details`/`get`.
- Known hook-order violations (no linter catches these): early returns before hooks
  in `workout-post.tsx`, `workout-muscle-split.tsx`, and `workout-stats.tsx`. Safe
  examples do all hooks first, then guard (`live.tsx`, `profile-page.tsx`).
  Conditional hooks: `use-post.ts` (`workoutId ? useQuery(...) : undefined`),
  `use-profile.ts` (`username ? useQuery(...) : currentUser` — both stable only
  because each mount has a fixed mode; toggling the arg between renders breaks
  hook order), and `use-drawer-menu.ts` / `exercises-drawer.tsx`
  (`disclosure ?? useDisclosure()`, safe only by caller discipline).

### Feature house style

- Each feature folder has `use-<feature>.ts` (returns a `useMemo`'d object typed as
  `UseXReturn`) + `<feature>-context.ts` using `createContext` from
  `@heroui/react-utils` (not React) returning a `[Provider, useXContext]` tuple with
  `strict: true` (except `drawer-menu`, which omits `strict`, so its context hook
  returns `undefined` instead of throwing). Wrappers mount providers per-page,
  never globally. Deviations: `routine/use-routine.ts` owns only `errors`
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
  `create-routine/page.tsx` (`jim-create-routine-*` keys); `edit-routine` uses plain
  `useState` plus a `useEffect` syncing from the query that can overwrite edits on
  any refetch.
- Forms: no form/validation library. HeroUI `Form` with
  `validationBehavior="native"` (or `"aria"`), either uncontrolled `FormData` or
  controlled `useState`; select options come from `*Validator.members` imported
  from `@/convex/schema`; single/multi-selects are modeled as `Set`s. Shared inputs:
  `InputField` (`numberOnly`, `allowDecimals`) and `DebouncedInput`, which commits
  only on blur (no timer) — that's what live-workout set inputs use. The create
  exercise form's `handleSelectionChange` closes over render-time `values` /
  `muscleGroupWeight`, so rapid successive selection changes can lose default weights.
- `PageContainer` renders duplicate navbars: an `invisible` placeholder plus a
  `fixed` `z-50` `backdrop-blur` copy (`max-w-5xl`) for both `topNavbar` and
  `bottomNavbar`. Both copies mount fully (`visibility: hidden` does not unmount),
  so effects/intervals/state run per copy: the live navbar gets two 1s duration
  intervals and two `FinishButton` Drawers/`WorkoutForm`s with their own
  mutations; `BottomNavbar` runs `activeWorkouts.current` twice (Convex dedupes
  the query, but disclosures duplicate). `DrawerPageContainer` mounts each once.

### Dates, numbers & charts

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
  workouts bucket on start day). The finish form initializes pickers as local
  `ZonedDateTime` but re-wraps `onChange` values as UTC, corrupting the displayed
  wall time while `toDate("").getTime()` still recovers the instant.
- `src/utils/workout/sets.ts` (`updateSetData`) mutates its array in place and is
  imported by both the frontend hook and the Convex `activeWorkouts.updateSet` —
  shared mutation logic across the boundary. `countSets` counts _all_ sets by
  default (only `calculateVolume` filters to `done` sets); `calculateVolume` gives
  `bw = 0` when `bodyweight` is `undefined`, zeroing bodyweight-type sets.
  In `updateSetData`, a defined-but-non-finite `reps`/`weight` is sanitized to
  `undefined` and _overwrites_ the stored value rather than preserving it; only
  `done === true` backfills missing values from `sets[setIndex - 1]` of the
  current exercise (default `0`). The live UI's previous-column click is a
  separate copy: it sends `previousSets` (the previous workout's sets from
  `pastExerciseSets` via `activeWorkouts.exercises`) with no `done` flag. `GetSupersetColor` returns `undefined` for negative supersets and superset checks
  must be `!== undefined` (0 is valid).
- Charts: `@nivo/*` `Responsive*` charts only, always inside `ChartWrapper`'s
  render-prop `(theme, nivoTheme, colors) => …` with a fixed `h-64 w-full` wrapper.
  `year`/`multi-year` spread `{...theme.timeRange}` _last_, overriding explicit props;
  `measures`/`statistics` discard `theme` and never spread it. Statistics `require()`s
  all 20 muscle PNGs inside the component body on every render; `lower back` is
  double-counted (both `core` and `back` groups), and the distribution denominator
  goes `NaN` on an empty result.

## UI quirks

- Tailwind v4 via `@tailwindcss/postcss` (no `tailwind.config.*`, no `@theme`);
  `src/app/globals.css` imports `tailwindcss`, the typography plugin, and the HeroUI
  plugin (`src/app/heroui.ts` = `heroui()`), with `@custom-variant dark (&:is(.dark *))`.
  Custom utilities: `my-prose`, `iphone-safe-inset` (bottom inset only), and
  `under-construction` (diagonal orange overlay, `z-index: 49` — deliberately just
  below the fixed `z-50` navbar). `cn()` comes only from `@heroui/react` and is used
  sparingly (~12 sites); most `className`s are plain strings. Dynamic class strings
  like `` `bg-${GetSupersetColor(...)}` `` are not statically scannable by Tailwind.
- Overlays use HeroUI `useDisclosure`: `DrawerMenu` (`placement="bottom"`) expects
  exactly 2 children (trigger, then content) — 1 child renders content with no
  trigger, ≥3 silently drops the trigger and all middle children (only the last
  renders); `SupersetDrawer` passes only content plus an externally-owned
  disclosure (its inner `DrawerMenuProvider` has no consumer). The render-prop
  drawers (`ExercisesDrawer`/`CreateExerciseDrawer`, `children(onOpen)`) are
  mutually incompatible with `DrawerMenu`'s positional children — a function
  child is not invoked, an element child throws `children is not a function`.
  Full-page right Drawers use `placement="right"`, `size="full"`,
  `hideCloseButton`. `ConfirmationDialog` requires a `disclosure` prop and renders
  no body/description (confirm is inert without `onConfirm`).
  `BackButton` calls `router.back()` then hard-navigates to `fallbackUrl` (default
  `"/"`) after 500ms if the URL didn't change. `zap()` from `@/utils/vibration`
  gives haptic feedback on press handlers.
- `DebouncedInput` overwrites in-progress typing when the parent's `value` changes;
  `InputField`'s `autoSelect` prop is dead (declared, never used) and its number
  sanitizer drops the _last character_ when multiple separators are present.
  `TextareaWithMentions` interpolates a `DOMRect` object into a width string
  (`[object DOMRect] px`) and fires `api.users.search` unconditionally, even with
  no `@` typed. Form guards are largely presentational: both inputs hardcode
  `type="search"` (so `type="number"`/`min` on the live set grid is dead),
  `parseInt`/`parseFloat` without `NaN` checks are rescued only by
  `updateSetData`'s `isFinite` guard, and `profile/edit`'s Save-disabled check
  compares a number to a string (`80 !== "80"`). `user.link` is stored verbatim
  and rendered with an unconditional `https://` prefix, so a correctly entered
  `https://example.com` becomes `https://https://example.com`; exercise
  `imageURL` is never writable (`exercises.create` takes no such arg) and only
  `exercises-list.tsx` falls back to `/favicon.ico`.
- Theme: `next-themes` with `attribute="class"`, `defaultTheme="system"`,
  `enableSystem`. The static `viewport.themeColor` media queries do not follow the
  app theme. `ThemeSwitcher` gates on a `mounted` flag (Skeleton until mount) and
  changes theme only via `SelectItem onPress` — no `onSelectionChange`.
  `TypographyH3` uses `text-md`, which is not a Tailwind default font-size.
  Clerk checks `resolvedTheme == "dark"` (loose) while `ChartWrapper` uses strict
  `===` — switching either to raw `theme` breaks System mode; `suppressHydrationWarning`
  sits only on `<html>`; `ChartWrapper` has no mounted gate, so dark loads flash
  the light palette until `resolvedTheme` resolves. `attribute="class"` is
  load-bearing for the `.dark` custom variant and HeroUI tokens.
- Mobile-first PWA: root `viewport` is locked (`userScalable: false`,
  `maximumScale: 1.0`, `viewportFit: "cover"`), `metadataBase` switches on
  `process.env.VERCEL` (not a production check) else `localhost:3000`, and
  `manifest.ts` is `display: "standalone"` with no
  `theme_color`/`scope`. Icons are duplicated: `src/app/icon3.png` ≡
  `public/icon-192x192.png`, `src/app/icon4.png` ≡ `public/icon-512x512.png`,
  `opengraph-image.png` ≡ `twitter-image.png` (regenerate both copies);
  `public/exercise-icon.webp` is orphaned. `public/sw.js` is push-only (no fetch
  caching/offline, no `install`/`activate`/`skipWaiting`), registered only on the
  settings page (`use-service-worker.ts`), with `/sw.js` served `no-cache` in
  `next.config.ts` — don't regenerate it. Its push handler calls `event.data.json()`
  unguarded and its click handler dereferences `event.notification.data`
  unconditionally (`data.path ?? "/"`). `global-error.tsx` reports via `Sentry.captureException` only
  inside a `useEffect`, and renders a bare `<html><body>` with no providers or theme.
- Sentry: `instrumentation.ts` registers server/edge configs + `onRequestError`;
  client config is `instrumentation-client.ts` (Replay with `maskAllText: false` /
  `blockAllMedia: false`, session sample 0.1, on-error sample 1.0,
  `tracesSampleRate: 1` everywhere, no `environment`/`release` anywhere). The DSN is
  hardcoded (public, not a secret) in all three configs — rotating it takes three
  edits. `next.config.ts` wraps with `withSentryConfig` (`tunnelRoute: "/monitoring"`,
  `widenClientFileUpload`, sourcemaps deleted after upload, `silent: !process.env.CI`);
  `/monitoring(.*)` must stay public in `proxy.ts` or tunnel POSTs get
  auth-redirected and client errors are lost. Builds need `SENTRY_AUTH_TOKEN`
  from gitignored `.env.sentry-build-plugin` — never
  commit it.

## Environment

Names referenced in code: `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT`,
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`,
`CLERK_WEBHOOK_SECRET`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY`, `ALLOWED_DEV_ORIGIN` (defaults to `localhost`; single string,
no comma-splitting). Backend-only names (`CLERK_JWT_ISSUER_DOMAIN`,
`CLERK_WEBHOOK_SECRET`, `VAPID_PUBLIC_KEY`) are read in `auth.config.ts` / `http.ts`
/ `actions.ts`, which run in Convex — set those in the Convex deployment's env,
not only `.env.local`. `NEXT_PUBLIC_*` are inlined at build time; `CI` affects Sentry
verbosity in `next.config.ts`. `.env.local` and `.env.sentry-build-plugin` are
gitignored (`design/` is tracked).
Deployments: there are production and non-production deployments, with separate
dev/prod auth instances; deployment identities and hostnames are kept outside
this repo. Local development targets the shared non-production Convex deployment
(via `NEXT_PUBLIC_CONVEX_URL`/`CONVEX_DEPLOYMENT`), so `convex dev` is not
isolated — schema and data changes are visible to anyone else using that
deployment, and a local DB is not fresh.
