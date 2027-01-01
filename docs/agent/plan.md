# Prioritization plan — upgrades first, then fixes on the latest stack

On-demand reference. Read this when asked "what should we do next?" or when
picking up work in a fresh session. Decisions below were agreed with the user
in Dec 2026; update this file when a phase lands or a decision changes. The
branching/PR rules, verification order, and Forgejo procedure live in the root
`AGENTS.md` and `docs/agent/forgejo.md` — this file does not duplicate them.

## Status snapshot (Jan 2027)

- **30 open Forgejo issues**: 27 in Phase 7 (milestone 9) and 3
  unmilestoned — #157 (post-promotion bug) and #270/#272 (larger new
  feature surfaces filed 2026-12-31). #270/#272 stay unmilestoned pending
  scoping and #157 is a bug fix, not Phase 7 feature work. Issue lists,
  priorities, and gating live in Forgejo (milestones + issue bodies),
  not here. Phase 6 is fully closed (milestone 8, verified against the
  promotion diff `0b45e50..704335d`).
- **Test suite**: 328 tests (27 files, via `convex-test` + Vitest;
  `pnpm verify` includes `vitest run`).
- **Current installed versions** (registry "latest" re-verified 2026-12-26 —
  Phase 3 targets landed; re-verify at implementation time, versions move):

  | Package                                                           | Installed                         | Latest then                       |
  | ----------------------------------------------------------------- | --------------------------------- | --------------------------------- |
  | `convex`                                                          | 1.52.0                            | 1.52.0                            |
  | `convex-ents`                                                     | 0.21.0                            | 0.21.0                            |
  | `convex-helpers`                                                  | 0.1.140                           | 0.1.140                           |
  | `convex-test`                                                     | 0.0.76                            | 0.0.76                            |
  | `vitest` / `vite`                                                 | 5.1.2 / 8.4.6                     | 5.1.2 / 8.4.6                     |
  | `@edge-runtime/vm` / `@vitest/coverage-v8`                        | 5.0.0 / 5.1.2                     | 5.0.0 / 5.1.2                     |
  | `next`                                                            | 16.5.3                            | 16.5.3                            |
  | `react` / `react-dom`                                             | 19.3.1                            | 19.3.1                            |
  | `@heroui/react`                                                   | 3.2.9 (v3, installed)             | 3.2.9 (v3)                        |
  | `@clerk/nextjs` / `@clerk/react` / `@clerk/backend` / `@clerk/ui` | 7.15.3 / 6.22.4 / 3.41.0 / 1.48.0 | 7.15.3 / 6.22.4 / 3.41.0 / 1.48.0 |
  | `postcss` / `tailwindcss`                                         | 8.4.49 / 4.1.14                   | 8.5.35 / 4.3.5                    |
  | `typescript` / `@typescript/native-preview`                       | 5.7.2 / 7.0.0-dev.20251230.1      | 7.1.2 / 7.0.0-dev.20260707.2      |
  | `eslint`                                                          | 9.x                               | 10.17.0                           |

## Principle

**Domain-split upgrades first; build and fix new issues on top of the latest
packages.** Backend fixes go immediately after the backend upgrades; frontend
fixes wait for HeroUI v3. Each upgrade phase gets its own `feature/*` branch
and the full gate (tests, `pnpm verify`, `convex dev --once` with a reviewed
`_generated` diff where applicable, `pnpm build`) before the next phase starts.

## Sequence

| Phase | Work                                                 | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- |
| **0** | **#150** — run `pnpm format` once, commit the result | ✅ Done (Dec 2026). Standalone branch; no code changes. `pnpm verify` green from then on.                                                                                                                                                                                                                                                                                                                                                                                                                                |     |
| **1** | **U1: Convex stack** (one umbrella issue)            | ✅ Done (Dec 2026, PR #177; umbrella #176). `convex` → 1.52.0, `convex-ents` → 0.21.0, `convex-helpers` → 0.1.140, `convex-test` → 0.0.76. Stage it: ents-only probe first (`convex-ents@0.21.0` peers `convex ^1.31.3`), then convex+helpers+convex-test together. Forcing chains: `convex-test@0.0.76` needs `convex ^1.46.0`; `convex-helpers@0.1.140` needs `convex ^1.49.0`. Watch codegen, `"use node"` actions, Clerk auth config.                                                                                |
| **2** | **U2: Test toolchain**                               | ✅ Done (Dec 2026, PR #180; umbrella #179). `vitest` → 5.1.2, `vite` → 8.4.6, `@edge-runtime/vm` → 5.0.0, coverage → 5.1.2. After U1 to isolate variables. #126 re-checked: the nested `ctx.runQuery` now inherits test identity under `convex-test@0.0.76`, so the duplicate-workout guard fires and its test pins that message.                                                                                                                                                                                        |
| **3** | **U4 then U5: Frontend platform**                    | ✅ Done (Dec 2026; umbrella #189, U4 #190, U5a Clerk #191, U5b Sentry #192; follow-up #193 for the `createRouteMatcher` → per-resource `auth.protect()` migration). Three upgrade commits, one per stage, full gate after each. Clerk Core 3 dropped `@clerk/clerk-react` for `@clerk/react` + `@clerk/ui/themes` (`baseTheme` → `theme`); Sentry 11 added the v10-baseline `dataCollection` to all three configs, then Sentry was removed entirely in PR #199 (no Sentry references remain in code or config). PR #194. |
| **4** | **P0 backend fixes** (on the new stack)              | ✅ Done (Dec 2026); all issues closed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **5** | **U3: HeroUI v2 → v3**                               | ✅ Done (Dec 2026, PR #229; `feature/heroui-v3` → `dev`). `@heroui/react` ^3.2.9 + `@heroui/styles`, `framer-motion` removed, compound components throughout, `useOverlayState`/`toast()`/`Separator`, local `createContext`. Promoted to `main` 2026-12-31 via PR #231 (fast-forward-only, human merge, head `0b45e50`); umbrella #263 closed.                                                                                                                                                                          |
| **6** | **P1 frontend fixes** (on HeroUI v3)                 | ✅ Done and promoted to `main` (Dec 2026; PR #271 → `dev`, promotion PR #273 human-merged fast-forward-only at `704335d`; staging E2E 17/17). Promotion-review fixes in PRs #274–#276, plus W/F/D colors #277 and optimistic-update immutability #278. All issues closed; milestone 8 closed.                                                                                                                                                                                                                            |
| **7** | **P2/P3 features + U6 minor-pin sweep**              | Open (milestone 9); contents in Forgejo. U6 last: `postcss`, Tailwind, TypeScript/tsgo, ESLint 10 probe. (The `*-in-the-middle` pins were removed as orphaned direct dependencies — no dependents in the lockfile after Sentry's removal.)                                                                                                                                                                                                                                                                               |

## #106 decision: bounds-first

#106 (no `returns:` validators or range/length checks on function args) was
done **bounds-first in P0**: bounds/range checks in handlers that index arrays
with caller-supplied indices, replacing the pinned unhandled-`TypeError`
tests with regression tests. The full `returns:`-validator policy is a
follow-up once #117 (read shapes) is tackled, since declaring `returns:`
forces normalizing those shapes first.

## Tiers

Priority tiers (P0–P3) and per-issue gating live in Forgejo — milestones and
issue bodies — not duplicated here. This file only records phase order and
decisions that are not derivable from an issue.

## Maintaining this plan

- Mark a phase done here (with the PR/branch name) when it lands on `dev`.
- If a registry version has moved since 2026-12-25, update the table and note
  the new check date.
- If the user changes a decision (e.g. #106 scope, upgrade grouping), edit
  this file in the same branch as the work that reflects it — don't leave
  stale decisions behind.
