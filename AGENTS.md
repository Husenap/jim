# Jim — agent notes

Gym tracker. Single pnpm package — no monorepo, no CI, unit tests via `convex-test` + Vitest (backend and shared utils) and Playwright E2E (`e2e/`). Stack: Next.js 16 (App Router,
Turbopack), React 19, TypeScript, Convex backend, Clerk auth, HeroUI v2, Tailwind CSS v4.
Core idea: when a user starts an active workout, their followers can watch it live,
read-only, in realtime; finished workouts appear in the home feed (followed people, or
discovery mode: everyone).

## Layout

- `src/app/` — App Router; route groups are URL-invisible: `(welcome-area)/` is only `/`,
  `(member-area)/` is everything else, `(routine)`/`(stats)`/`(categories)` are organizational
  only. `@/*` maps to `./src/*`. See `src/app/AGENTS.md`.
- `src/components/` — feature folders; feature-context providers mount per-page, never
  globally (the auth/theme `<Providers>` shell is in the root `layout.tsx`). See `src/components/AGENTS.md`.
- `src/convex/` — Convex backend: `schema.ts`, one file per domain, `http.ts`,
  `migrations.ts`, `functions.ts` (custom function builders), `types.ts`. See `src/convex/AGENTS.md`.
- `src/utils/` — shared helpers; `src/utils/workout/` is shared by frontend and Convex. See `src/utils/AGENTS.md`.
- `public/sw.js` — hand-written, push-only service worker. `design/` is not app code but is tracked; `README.md` has no setup docs.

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
pnpm verify            # typecheck + lint + format:check + vitest run
```

- Scripts: `dev`/`build`/`start`, `typecheck`/`lint`/`format`/`format:check`/`verify`,
  `test*` (Vitest), `test:e2e*` (Playwright). ESLint is flat config (`eslint.config.mjs`:
  `eslint-config-next/core-web-vitals` + `typescript` + `eslint-config-prettier`, ESLint 9
  pinned; ESLint 10 trips peer warnings). The three ignore lists differ
  (exhaustive): `tsconfig.json` excludes only `node_modules`,
  `public/sw.js`, and `./src/convex/_generated`; ESLint's `globalIgnores`
  is `.next/**`, `out/**`, `build/**`, `coverage/**`, `test-results/**`,
  `playwright-report/**`, `next-env.d.ts`, `src/convex/_generated/**`,
  and `public/sw.js`; `.prettierignore` is `.next/`, `node_modules/`,
  `out/`, `build/`, `coverage/`, `test-results/`, `playwright-report/`,
  `pnpm-lock.yaml`, and `src/convex/_generated/**` (no `next-env.d.ts`
  or `public/sw.js`).
- pnpm only, pinned via `"packageManager": "pnpm@11.3.0"` — `npm`/`yarn` break the
  lockfile. No `engines` pin; the only Node pin is Convex's `"nodeVersion": "22"`.
  Don't hand-edit `pnpm-lock.yaml` (v9). `pnpm-workspace.yaml` has no `packages:`
  field (single package, not a workspace); pnpm 11 reads only auth/registry/TLS/proxy
  settings from `.npmrc` (none exists) — hoisting/build approvals live in
  `pnpm-workspace.yaml`. Before touching `package.json`, `pnpm-workspace.yaml`,
  `tsconfig.json`, or `convex.json`, read `docs/agent/toolchain.md`.
- `tsconfig.json`: strict, `noEmit`, `moduleResolution: "bundler"` (Next 16.5 manages
  this file and re-adds `esModuleInterop` on build; `@clerk/ui/themes` only resolves
  under `bundler`), Convex-required `target: ESNext` + `webworker` in `lib`, no
  `noUncheckedIndexedAccess`; _includes_ `next-env.d.ts` (gitignored, not excluded), excludes
  only `node_modules`, `public/sw.js`, `src/convex/_generated/**`.
- `.prettierrc` has only the Tailwind plugin, no options. Verification order: `convex dev`
  (if backend changed) → `pnpm verify` → `pnpm build`. If `pnpm` aborts on a modules-dir
  purge prompt in a non-TTY shell (only when `node_modules` settings changed), use `CI=true pnpm …` or the local binaries (`./node_modules/.bin/tsc`, `eslint`, `prettier`).

## Branching & deployment flow

- Work on a `feature/<feature>` branch and test it locally (verification order above). Do
  not develop directly on `dev` or `main`.
- Agents may create and push `feature/<feature>` branches only. **Never merge into `dev`
  or `main` locally, and never push directly to `dev` or `main`** — merges go through
  pull requests only, even when locally verified. An agent may create and merge PRs via
  the Forgejo API only when the user explicitly instructs it to — except the
  `dev` → `main` promotion, which is human-only (failsafe below); otherwise the user
  merges in the hosting interface.
- **Never merge `dev` into `main` — failsafe, no exceptions.** Not locally, and not via
  the Forgejo API (`POST .../pulls/{index}/merge`), even when explicitly asked and even
  when staging has passed. The `dev` → `main` promotion PR may be opened by an agent, but
  merging it is human-only: if asked to do it, stop and tell the user to merge it in the
  hosting interface themselves.
- Flow: `feature/<feature>` → PR → `dev` → tested in staging (non-production) → PR →
  `main` → prod. Keep history linear — no new merge commits: feature PRs squash-merge
  into `dev`, the `dev` → `main` promotion is fast-forward-only, so `main` and `dev`
  share identical history (`main` is a behind-pointer). Auto-delete of the source branch
  is off; delete feature branches manually (below). No CI — testing is manual (local
  checks plus staging), no gate on merge.
- Local `dev`/`main` checkouts may be fetched and fast-forwarded (`git pull --ff-only`), but
  never merged into, rebased onto, or force-pushed.
- After a PR is merged, delete its `feature/<feature>` branch — both the remote and local copies.

## Forgejo API

- API paths are relative to `/api/v1` (e.g. `repos/{owner}/{repo}/pulls`,
  `.../pulls/{index}/merge`, `.../issues`, `.../issues/{index}`). Instance, repo, and
  credentials live in a machine-local, untracked store at
  `~/.config/opencode/forgejo-jim/` (`forgejo.env` mode `0600`, plus a local-only
  `forgejo.md` reference — read that first). Source `forgejo.env` in-process only and unset
  afterwards; never commit, log, print, or store the token in the repo or scratch files.
  Least privilege: `write:repository` for PR create/merge, `write:issue` for issues. If the store is missing or an API call returns 401/403, stop and ask the user to refresh the token.
- Before creating or merging a PR, or filing/closing an issue, read `docs/agent/forgejo.md`.

## Environment

Names referenced in code: `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT`,
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`,
`CLERK_WEBHOOK_SECRET`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY`, `ALLOWED_DEV_ORIGIN` (defaults to `localhost`; single string, no
comma-splitting), `VERCEL` / `VERCEL_URL` (Vercel-set; `VERCEL_URL` is
this deployment's hostname, used for `authorizedParties` in `src/proxy.ts`).
Backend-only names (`CLERK_JWT_ISSUER_DOMAIN`, `CLERK_WEBHOOK_SECRET`,
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`) are read in `auth.config.ts` / `http.ts` / `actions.ts`, which run in
Convex — set those in the Convex deployment's env, not only `.env.local`. `NEXT_PUBLIC_*`
are inlined at build time.
`.env.local` is gitignored. Test-only names (E2E/CI, not app runtime): `CI`,
`CLERK_PUBLISHABLE_KEY`, `CLERK_TESTING_TOKEN`, `CLERK_FAPI`, and the `E2E_*`
names (e.g. `E2E_HOST_ID`, `E2E_STAGING`, `E2E_STAGING_BASE_URL`,
`E2E_OWNER_EMAIL`, `E2E_SPECTATOR_EMAIL`). Deployments: production and
non-production, with separate dev/prod auth instances; deployment identities and hostnames
are kept outside this repo. Local development targets the shared non-production Convex
deployment (via `NEXT_PUBLIC_CONVEX_URL`/`CONVEX_DEPLOYMENT`), so `convex dev` is not
isolated — schema/data changes are visible to anyone else using it, and a local DB is not fresh.

## Where guidance lives

Nested `AGENTS.md` files load automatically on the first read or directory listing inside
their subtree (not at session start); edits to a nested file after it loads are not picked
up until a new session. This root file and `docs/agent/*.md` load only when read explicitly.
Keep this root file to cross-cutting, cheap rules; put subtree rules in that subtree's
`AGENTS.md` (maximum depth: `src/*`); put narrow-trigger details in `docs/agent/`. Never
duplicate a rule — add a pointer instead. Keep files lean — no hard line budget, but flag when a file bloats.

| Area                                                                                                                       | File                          | Loads                                                                     |
| -------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------- |
| `src/convex/**`                                                                                                            | `src/convex/AGENTS.md`        | Auto, on first read in `src/convex/`                                      |
| `src/app/**`, `src/proxy.ts`                                                                                               | `src/app/AGENTS.md`           | Auto, on first read in `src/app/` — read it before editing `src/proxy.ts` |
| `src/components/**`                                                                                                        | `src/components/AGENTS.md`    | Auto, on first read in `src/components/`                                  |
| `src/utils/**`                                                                                                             | `src/utils/AGENTS.md`         | Auto, on first read in `src/utils/`                                       |
| `actions.ts`, `http.ts`, `notifications.ts`, `pushNotifications.ts`, `crons.ts`, `public/sw.js`, service-worker components | `docs/agent/push-webhook.md`  | On demand                                                                 |
| Stats/calendar/measures pages, `ChartWrapper`, dates & zones                                                               | `docs/agent/dates-charts.md`  | On demand                                                                 |
| `e2e/**`, `playwright.config.ts`, Playwright MCP / interactive browser verification                                        | `docs/agent/playwright.md`    | On demand                                                                 |
| `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, `convex.json`                                                      | `docs/agent/toolchain.md`     | On demand                                                                 |
| Writing library code or upgrading a library                                                                                | `docs/agent/external-docs.md` | On demand                                                                 |
| Creating/merging a PR, filing/closing an issue                                                                             | `docs/agent/forgejo.md`       | On demand                                                                 |
| Agent workflow: branch → PR → review → merge → staging, incl. the `dev` → `main` promotion review loop                     | `docs/agent/workflow.md`      | On demand                                                                 |
| "What should we do next?" / prioritization & upgrade sequence                                                              | `docs/agent/plan.md`          | On demand                                                                 |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
