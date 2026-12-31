# Prioritization plan — upgrades first, then fixes on the latest stack

On-demand reference. Read this when asked "what should we do next?" or when
picking up work in a fresh session. Decisions below were agreed with the user
in Dec 2026; update this file when a phase lands or a decision changes. The
branching/PR rules, verification order, and Forgejo procedure live in the root
`AGENTS.md` and `docs/agent/forgejo.md` — this file does not duplicate them.

## Status snapshot (Dec 2026)

- **45 open Forgejo issues** (after closing Phase 5 umbrella #263 on the
  #231 promotion): 15 in Phase 6 (P1 frontend fixes — the code landed on
  `dev` via PR #271, but the issues remain open pending promotion via PR
  #273 — #108 and #115 are the two already closed), 29 in Phase 7 (P2/P3 features + U6 minor-pin sweep, including
  the 11 old feature requests: #5, #9, #25, #28, #35, #65, #71, #73, #83,
  #91, #93), plus #157 (post-promotion bug, unmilestoned). Cross-linked
  both ways where related-but-distinct; see the issues themselves for
  the link notes.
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
| **4** | **P0 backend fixes** (on the new stack)              | ✅ Done (Dec 2026). #109, #110, #106, #112, #114, #119, #120, #121, #122 — all nine closed.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **5** | **U3: HeroUI v2 → v3**                               | ✅ Done (Dec 2026, PR #229; `feature/heroui-v3` → `dev`). `@heroui/react` ^3.2.9 + `@heroui/styles`, `framer-motion` removed, compound components throughout, `useOverlayState`/`toast()`/`Separator`, local `createContext`. Promoted to `main` 2026-12-31 via PR #231 (fast-forward-only, human merge, head `0b45e50`); umbrella #263 closed.                                                                                                                                                                          |
| **6** | **P1 frontend fixes** (on HeroUI v3)                 | ✅ Done on `dev` (Dec 2026, PR #271; promotion to `main` via PR #273 pending human merge). #113, #128, #130, #131, #132, #133–#136, #138, #148, #149, plus #108/#115/#123/#124/#125.                                                                                                                                                                                                                                                                                                                                     |
| **7** | **P2/P3 features + U6 minor-pin sweep**              | #5, #9, #35, #65, #71, #91, #93, #73, #25, #28, #83, rest of P2. U6 last: `postcss`, Tailwind, TypeScript/tsgo, ESLint 10 probe. (The `*-in-the-middle` pins were removed as orphaned direct dependencies — no dependents in the lockfile after Sentry's removal.)                                                                                                                                                                                                                                                       |

## #106 decision: bounds-first

#106 (no `returns:` validators or range/length checks on function args) is done
**bounds-first in P0**: audit every handler that indexes an array with
caller-supplied indices (and checks array lengths), add explicit bounds/range
checks, throw a clear error, and replace the pinned unhandled-`TypeError`
tests (e.g. `activeWorkouts.test.ts:205`, `exerciseIndex: 99`) with regression
tests. The full `returns:`-validator policy is a follow-up once #117
(inconsistent read shapes — raw thenables vs `.doc()`) is tackled, since
declaring `returns:` forces normalizing those shapes first.

## Tiers

### P0 — privacy, data loss/corruption, broken core flows

#106 (bounds-first), #109 (write-side ownership chain), #110 (spectating
leaks), #112 (`updateSetData` overwrites on non-finite input), #114
(`paginatedWorkouts` silent empty page), #119 (immutable refcount),
#120 (webhook wipes `pushSubscriptions`), #121 (webhook construction/
idempotency), #122 (`deleteFromClerk` throws/orphans).

### P1 — core-flow correctness

#108 (ownership guard consistency), #113 (superset cleanup), #115
(unbounded queries), #116 (all-or-nothing reads), #123 (push subscription
dedup/crash), #124 (runAfter rollback), #125 (self-follow), #128 (hook order),
#130 (fire-and-forget mutations), #131 (optimistic updates), #132 (duplicate
navbars), #133 (sick-leave UTC), #134 (statistics window), #135 (`endTime`
dead/corrupt finish form), #136 (`calculateVolume` bodyweight zeroing), #138
(input fields), #148 (edit-routine refetch), #149 (chart rendering).

### P2 — robustness, polish, gated features

#5 (edit/delete custom exercises — gated on #119/#116/#109), #9 (edit
completed workouts), #35 (reorder stub), #65 (sets per exercise — gated on
#118), #71 (rolling-average stats — gated on #134/#116/#149), #91 (exercise
history — gated on #136/#134), #93 (other users' routines stub), #73
(left/right reps — build on fixed #138), #107 (error swallowing), #117
(read shapes), #118 (schema hygiene), #126 (test harness identity),
#127 (migrations), #129 (context `isPending`/`isError`), #137 (`time-diff`
seconds), #139 (mentions textarea), #140 (link double-prefix), #141
(overlays), #142 (theme), #143 (service worker),
#145 (proxy `/api` redirect), #146 (import-time env crashes), #147 (dead code).

### P3 — enhancements & deferred

#25 (rest timer — needs design decision: local-only vs synced), #28 (swipe
to reveal buttons), #83 (notify commenters — gated on #123/#124), #150
(reformat — Phase 0 above), all package upgrades U1–U6 (Phases 1–3, 5, 7).

## Maintaining this plan

- Mark a phase done here (with the PR/branch name) when it lands on `dev`.
- If a registry version has moved since 2026-12-25, update the table and note
  the new check date.
- If the user changes a decision (e.g. #106 scope, upgrade grouping), edit
  this file in the same branch as the work that reflects it — don't leave
  stale decisions behind.
