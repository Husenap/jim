# Prioritization plan — bugs first, then small feature milestones

On-demand reference. Read this when asked "what should we do next?" or when
picking up work in a fresh session. Decisions below were agreed with the user
in Dec 2026 and re-planned on 2027-01-01; update this file when a phase lands
or a decision changes. The branching/PR rules, verification order, and Forgejo
procedure live in the root `AGENTS.md` and `docs/agent/forgejo.md` — this file
does not duplicate them. Forgejo (milestones + issue bodies) is the source of
truth for issue lists and gating; this file only records phase order and
decisions that are not derivable from an issue.

## Status snapshot (Jan 2027, re-verified 2027-01-01)

- **26 open Forgejo issues**: 24 in Phases 9–13 and 15–21, and 2 unmilestoned
  and parked as undecided — [#65](https://git.husseintaher.eu/husenap/jim/issues/65)
  and [#73](https://git.husseintaher.eu/husenap/jim/issues/73). Phase 14
  (iso-lateral sets) was closed empty when [#73](https://git.husseintaher.eu/husenap/jim/issues/73)
  was parked, so the numbering has a gap. Phase 8 is done and promoted to
  `main` (promotion PR #284, fast-forward-only at `045b460`); milestone 10 is
  closed. Phase 9 has two closed issues: [#137](https://git.husseintaher.eu/husenap/jim/issues/137),
  closed as intentional on 2027-01-01, and [#157](https://git.husseintaher.eu/husenap/jim/issues/157),
  fixed via PR #287 in the #284 promotion. Every milestoned issue now has a
  written spec in its body; the parked two do not.
- **Current installed versions** (re-verified 2027-01-01 — unchanged since
  2026-12-26; re-verify at implementation time, versions move):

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

**Bugs frontloaded; cleanup immediately after; hardening before features;
features in small, single-theme milestones.** All `bug` issues (Phases 8–10)
land before any feature work. Cleanup and the U6 minor-pin sweep moved ahead
of the features (Phase 11), deliberately reversing the old "sweep last"
principle — feature work from Phase 12 onward lands on the bumped stack.
Backend hardening (Phase 12) de-risks later features. The former large
Phases 12 and 13 were split: risky or data-model features sit alone
(Phases 15 and 16) so their design passes are not buried in a bundle.
Undecided features are parked unmilestoned, not planned. Each phase gets its
own `feature/*` branch and the full gate (tests, `pnpm verify`, `convex dev
--once` with a reviewed `_generated` diff where applicable, `pnpm build`)
before the next phase starts.

## Sequence

| Phase  | Work                                                   | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0**  | **#150** — run `pnpm format` once, commit the result   | ✅ Done (Dec 2026). Standalone branch; no code changes. `pnpm verify` green from then on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **1**  | **U1: Convex stack** (one umbrella issue)              | ✅ Done (Dec 2026, PR #177; umbrella #176). `convex` → 1.52.0, `convex-ents` → 0.21.0, `convex-helpers` → 0.1.140, `convex-test` → 0.0.76. Stage it: ents-only probe first (`convex-ents@0.21.0` peers `convex ^1.31.3`), then convex+helpers+convex-test together. Forcing chains: `convex-test@0.0.76` needs `convex ^1.46.0`; `convex-helpers@0.1.140` needs `convex ^1.49.0`. Watch codegen, `"use node"` actions, Clerk auth config.                                                                                                                                                   |
| **2**  | **U2: Test toolchain**                                 | ✅ Done (Dec 2026, PR #180; umbrella #179). `vitest` → 5.1.2, `vite` → 8.4.6, `@edge-runtime/vm` → 5.0.0, coverage → 5.1.2. After U1 to isolate variables. #126 re-checked: the nested `ctx.runQuery` now inherits test identity under `convex-test@0.0.76`, so the duplicate-workout guard fires and its test pins that message.                                                                                                                                                                                                                                                           |
| **3**  | **U4 then U5: Frontend platform**                      | ✅ Done (Dec 2026; umbrella #189, U4 #190, U5a Clerk #191, U5b Sentry #192; follow-up #193 for the `createRouteMatcher` → per-resource `auth.protect()` migration). Three upgrade commits, one per stage, full gate after each. Clerk Core 3 dropped `@clerk/clerk-react` for `@clerk/react` + `@clerk/ui/themes` (`baseTheme` → `theme`); Sentry 11 added the v10-baseline `dataCollection` to all three configs, then Sentry was removed entirely in PR #199 (no Sentry references remain in code or config). PR #194.                                                                    |
| **4**  | **P0 backend fixes** (on the new stack)                | ✅ Done (Dec 2026); all issues closed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **5**  | **U3: HeroUI v2 → v3**                                 | ✅ Done (Dec 2026, PR #229; `feature/heroui-v3` → `dev`). `@heroui/react` ^3.2.9 + `@heroui/styles`, `framer-motion` removed, compound components throughout, `useOverlayState`/`toast()`/`Separator`, local `createContext`. Promoted to `main` 2026-12-31 via PR #231 (fast-forward-only, human merge, head `0b45e50`); umbrella #263 closed.                                                                                                                                                                                                                                             |
| **6**  | **P1 frontend fixes** (on HeroUI v3)                   | ✅ Done and promoted to `main` (Dec 2026; PR #271 → `dev`, promotion PR #273 human-merged fast-forward-only at `704335d`; staging E2E 17/17). Promotion-review fixes in PRs #274–#276, plus W/F/D colors #277 and optimistic-update immutability #278. All issues closed; milestone 8 closed.                                                                                                                                                                                                                                                                                               |
| **8**  | **Bugs: backend** (milestone 10)                       | ✅ Done and promoted to `main` (PR #283 → `dev`; promotion PR #284 human-merged fast-forward-only at `045b460`; promotion-review fixes in PRs #285–#287, which also closed [#157](https://git.husseintaher.eu/husenap/jim/issues/157)). Milestone 10 closed. [#107](https://git.husseintaher.eu/husenap/jim/issues/107), [#116](https://git.husseintaher.eu/husenap/jim/issues/116). Foundational: [#116](https://git.husseintaher.eu/husenap/jim/issues/116) unblocks [#5](https://git.husseintaher.eu/husenap/jim/issues/5) and [#9](https://git.husseintaher.eu/husenap/jim/issues/9).   |
| **9**  | **Bugs: frontend** (milestone 11)                      | [#129](https://git.husseintaher.eu/husenap/jim/issues/129), [#145](https://git.husseintaher.eu/husenap/jim/issues/145), [#146](https://git.husseintaher.eu/husenap/jim/issues/146), [#140](https://git.husseintaher.eu/husenap/jim/issues/140). [#157](https://git.husseintaher.eu/husenap/jim/issues/157) done via PR #287 (in the #284 promotion); [#137](https://git.husseintaher.eu/husenap/jim/issues/137) closed as intentional. Also fold in the bare `<html><body>` in `src/app/global-error.tsx` noted when [#144](https://git.husseintaher.eu/husenap/jim/issues/144) was closed. |
| **10** | **Bugs: UI foundations & push** (milestone 12)         | [#141](https://git.husseintaher.eu/husenap/jim/issues/141), [#142](https://git.husseintaher.eu/husenap/jim/issues/142), [#143](https://git.husseintaher.eu/husenap/jim/issues/143). Shared-component and delivery foundations features build on; [#143](https://git.husseintaher.eu/husenap/jim/issues/143) gates [#83](https://git.husseintaher.eu/husenap/jim/issues/83).                                                                                                                                                                                                                 |
| **11** | **Cleanup & U6 minor-pin sweep** (milestone 21)        | [#147](https://git.husseintaher.eu/husenap/jim/issues/147), [#281](https://git.husseintaher.eu/husenap/jim/issues/281). Moved ahead of all features (was Phase 18). Sweep staged one package at a time; re-verify "latest" at implementation. (The `*-in-the-middle` pins were removed as orphaned direct dependencies — no dependents in the lockfile after Sentry's removal.)                                                                                                                                                                                                             |
| **12** | **Backend hardening & notifications** (milestone 22)   | [#117](https://git.husseintaher.eu/husenap/jim/issues/117), [#118](https://git.husseintaher.eu/husenap/jim/issues/118), [#127](https://git.husseintaher.eu/husenap/jim/issues/127), [#83](https://git.husseintaher.eu/husenap/jim/issues/83). [#117](https://git.husseintaher.eu/husenap/jim/issues/117)/[#118](https://git.husseintaher.eu/husenap/jim/issues/118) underpin [#5](https://git.husseintaher.eu/husenap/jim/issues/5); [#83](https://git.husseintaher.eu/husenap/jim/issues/83) after [#143](https://git.husseintaher.eu/husenap/jim/issues/143) push delivery.               |
| **13** | **Active-workout interactions** (milestone 23)         | [#25](https://git.husseintaher.eu/husenap/jim/issues/25), [#35](https://git.husseintaher.eu/husenap/jim/issues/35), [#28](https://git.husseintaher.eu/husenap/jim/issues/28). Split from old Phase 12: no snapshot/data-model changes. [#25](https://git.husseintaher.eu/husenap/jim/issues/25) first (highest user pain, self-contained), then [#35](https://git.husseintaher.eu/husenap/jim/issues/35) (check superset invariants) and [#28](https://git.husseintaher.eu/husenap/jim/issues/28) (re-implement the swipe pattern with HeroUI v3 / CSS, not framer-motion).                 |
| **14** | —                                                      | Closed empty: held only [#73](https://git.husseintaher.eu/husenap/jim/issues/73) (iso-lateral sets), parked as undecided on 2027-01-01. Re-milestone [#73](https://git.husseintaher.eu/husenap/jim/issues/73) only when wanted.                                                                                                                                                                                                                                                                                                                                                             |
| **15** | **Edit completed workouts** (milestone 25)             | [#9](https://git.husseintaher.eu/husenap/jim/issues/9) alone. Riskiest editing feature: finished workouts are backed by immutable snapshots (`immutableExercises`, `pastExerciseSets`), so the design pass on what is editable and whether snapshots are rewritten comes first. Depends on [#116](https://git.husseintaher.eu/husenap/jim/issues/116).                                                                                                                                                                                                                                      |
| **16** | **Edit/delete custom exercises** (milestone 26)        | [#5](https://git.husseintaher.eu/husenap/jim/issues/5) alone. Biggest exercise-model feature — edits/deletes must not break historical routines/workouts via `immutableExercises` snapshots. Depends on [#116](https://git.husseintaher.eu/husenap/jim/issues/116), [#117](https://git.husseintaher.eu/husenap/jim/issues/117), and [#118](https://git.husseintaher.eu/husenap/jim/issues/118).                                                                                                                                                                                             |
| **17** | **Other users' routines** (milestone 27)               | [#93](https://git.husseintaher.eu/husenap/jim/issues/93) alone. Split from old Phase 13; [#65](https://git.husseintaher.eu/husenap/jim/issues/65) (sets per exercise in routines) was parked as undecided. Specced 2027-01-01; still open at implementation: everyone vs. followers-only visibility, privacy toggle, and naming a copy when the saver already has a routine with the same name.                                                                                                                                                                                             |
| **18** | **Stats & exercise history** (milestone 28)            | [#71](https://git.husseintaher.eu/husenap/jim/issues/71), [#91](https://git.husseintaher.eu/husenap/jim/issues/91). Chart-heavy reads after Phase 10 chart/theme plumbing.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **19** | **Body measurements** (milestone 29)                   | [#270](https://git.husseintaher.eu/husenap/jim/issues/270). Body circumference in cm, trend charts, sparse-data handling. Large spec with open questions recorded in the issue body.                                                                                                                                                                                                                                                                                                                                                                                                        |
| **20** | **Nutrition: logging & meals** (milestone 30)          | [#272](https://git.husseintaher.eu/husenap/jim/issues/272) — the logging half of the old [#272](https://git.husseintaher.eu/husenap/jim/issues/272): food search/frequent/manual entry, meals, daily balance and macro cards, day navigation, per-100g model.                                                                                                                                                                                                                                                                                                                               |
| **21** | **Nutrition: trends & adaptive target** (milestone 31) | [#280](https://git.husseintaher.eu/husenap/jim/issues/280) — the trends half, split from [#272](https://git.husseintaher.eu/husenap/jim/issues/272): intake-vs-target and smoothed weight-trend charts, adaptive burn/target estimation (pure, unit-tested). Depends on Phase 20 logging.                                                                                                                                                                                                                                                                                                   |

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
decisions that are not derivable from an issue. Parked issues
([#65](https://git.husseintaher.eu/husenap/jim/issues/65),
[#73](https://git.husseintaher.eu/husenap/jim/issues/73)) are undecided, not
deprioritized: they stay open and unmilestoned until the user decides they
want them, then they get a milestone.

## Maintaining this plan

- Mark a phase done here (with the PR/branch name) when it lands on `dev`.
- If a registry version has moved since 2027-01-01, update the table and note
  the new check date.
- If the user changes a decision (e.g. #106 scope, upgrade grouping), edit
  this file in the same branch as the work that reflects it — don't leave
  stale decisions behind.
