---
name: build
description: Build anything end to end — plan with the user one decision at a time, refine the plan, implement it in slices, verify, review and squash-merge the feature PR to dev, confirm staging is READY, then review-loop the dev → main promotion PR until no blocking or in-scope findings remain. Use when the user says "build X", "build the … feature", "implement …", "do the …", "build phase N", or otherwise asks to build something through to a ready promotion PR. Do not use for a plan-only request, a quick question, or a trivial one-off fix where the full loop is not wanted — those follow docs/agent/workflow.md directly.
---

# Build

One request ("build X") runs the whole loop below, in order, without
stopping between stages — whether X is a phase, a milestone, a single
issue, a feature, or something with no issue at all. The detailed
rules live in the on-demand docs — read them before the stage they
govern, and do not duplicate them here:

- Branching, merging, and the `dev` → `main` failsafe: root `AGENTS.md`
  ("Branching & deployment flow").
- Sequence and verification: `docs/agent/workflow.md` (steps 0–8 and the
  "dev → main promotion review loop").
- Forgejo API mechanics: `docs/agent/forgejo.md`.
- Phase order and issue lists, when the work maps onto one:
  `docs/agent/plan.md` (Forgejo milestones and issue bodies are the
  source of truth).
- Design-skill routing for frontend work:
  `docs/agent/frontend-skills.md`.

## What "build X" authorizes

The request is up-front authorization for the entire loop: planning,
implementation, opening feature and fix PRs, fresh independent reviews,
squash-merging those PRs into `dev` via the Forgejo API, staging
`READY` confirmation, and opening/updating the promotion PR.

It does **not** authorize merging `dev` into `main` — ever. That merge
is human-only, fast-forward-only, in the hosting interface. If asked to
do it, stop and hand over.

A narrower explicit instruction wins over the default loop ("plan only",
"don't merge", "stop after the feature PR", "run staging E2E"). Staging
E2E is never run unless explicitly asked for that run.

## 1. Scope the work — fetch, don't guess

1. Start from the request itself. If it names a phase or milestone,
   look it up in `docs/agent/plan.md` first to enumerate *every*
   issue. If it names issue numbers directly, fetch those issues.
   Then fetch each issue's body and comments via the Forgejo
   API (`docs/agent/forgejo.md`; endpoint details and the credential
   store live in the local-only
   `~/.config/opencode/forgejo-jim/forgejo.md`, per root `AGENTS.md`),
   and check `docs/agent/plan.md` for gating and dependents. If the
   store is missing or a call returns 401/403, stop and ask the user
   to refresh the token — do not proceed on memory. Work with no
   issue behind it is fine: the request is the brief.
2. Note what is already settled in the issues/plan vs. what is not.
   Never invent acceptance criteria, data-model, ownership, or sync
   behaviour. If a decision is not recorded, it goes to the user.

## 2. Plan with the user, one decision at a time

1. Ask the design questions **one at a time**, waiting for each answer
   before asking the next — do not dump a questionnaire. Cover, as
   applicable: scope in/out, missing-data and error behaviour,
   acceptance criteria including negative cases, test seams, and
   E2E scope. For frontend work, first load the design skills per
   `docs/agent/frontend-skills.md` — new pages/features and aesthetic
   reshaping: `frontend-design`, then `ui-ux-pro-max`; editing or
   polishing existing UI: `ui-ux-pro-max`.
2. After collecting the input, **reiterate and refine the plan
   yourself**: goal, acceptance criteria, affected surface
   (`src/convex/…`, `src/utils/…`, `src/components/…`, `src/app/…`,
   schema/index changes), vertical slices ordered by dependency, and
   where each test goes. Present the refined plan and get the user's
   go-ahead before implementing.
3. **Do not start implementing until the plan is ready.** If a slice
   surfaces an invariant or decision the plan did not cover, stop and
   re-plan instead of expanding the slice silently.

## 3. Implement on one feature branch

1. Fast-forward `dev`, then branch `feature/<slug>` (e.g.
   `feature/phase-8-backend-bugs`, `feature/notifications-retry`).
   Never develop on `dev` or `main`. If `dev` moves underneath, rebase
   the feature onto `dev` — never merge `dev` into the feature.
2. Work each slice red → green where a unit test is the seam
   (`src/convex/` and `src/utils/`): failing test first, smallest
   change that passes it, run that slice's test before moving on.
   Frontend-only slices name their check instead — a unit test where
   the slice is a pure component helper, otherwise a targeted
   Playwright project or the screenshot set — rather than forcing a
   unit test where none fits. One commit per slice where sensible.
3. Verify per `docs/agent/workflow.md` step 2: `pnpm exec convex dev
--once` if backend code changed, reviewing any `_generated` diff
   before `pnpm verify`; then `pnpm verify`, then `pnpm build`.
   Frontend changes get a `web-design-guidelines` audit of the diff
   before opening a PR — fix findings in the changed files first;
   findings in untouched code are out of scope. E2E, when needed, is
   local only and narrowest (`pnpm exec playwright test
   --project=…`), never staging by default.
4. Commit and push the feature branch only, with a message stating
   what changed and how it was verified.

## 4. Feature PR → review → squash-merge → staging

1. Open one PR against `dev` via the Forgejo API with the plan
   restated in the body, verification evidence, and `Closes #<issue>`
   only for issues the PR actually resolves. Follow the PR-body rules
   in `docs/agent/workflow.md` step 4 (screenshots for UI PRs).
   **Never put private deployment details in a PR body** — no Vercel
   deployment IDs, project/team IDs, or non-public hostnames. State
   only the head SHA and that staging is `READY` or pending.
   If the work completes a phase or milestone entry in
   `docs/agent/plan.md`, then add the "done" marking (PR number,
   branch name, corrected issue counts) as a follow-up commit in the
   feature branch, re-run `pnpm verify` (at minimum the format
   check), push it, and update the PR body with the new head SHA
   before the review below. A partial landing updates issue counts
   only, not a "done" marking. Work without a plan.md entry skips
   this.
2. Get a **fresh independent review** from a `reviewer` subagent
   (never the agent that wrote the change), with the PR URL, original
   brief, diff range, and prior findings. For UI PRs, require the
   reviewer to view every before/after screenshot in the PR body,
   state which screenshots they viewed, and critically judge the
   visual match, and to load the `web-design-guidelines` skill and
   audit the changed frontend files (`docs/agent/workflow.md` step
   5). Triage the findings critically — do not rubber-stamp them:
   fix blockers always, should-fixes when they are in the changed
   code and within the goal, and nits only when trivial and in the
   changed code. Defer the rest (record what was deferred and why in
   the PR body); guideline/audit findings in untouched code are out
   of scope. Push fixes with `--force-with-lease`, update the PR
   body with the new head SHA, and — for UI fixes — re-capture the
   "after" screenshots in the PR body (`docs/agent/workflow.md` step
   4). Get another fresh review only when a fix was substantive.
   Repeat until no blocking or in-scope findings remain.
3. Squash-merge via the API (`{"Do": "squash"}`) after verifying
   state and mergeability before and after. Delete the feature
   branch (remote and local) and fast-forward `dev`.
4. Confirm the staging deploy for the post-merge `dev` head SHA is
   `READY` via the Vercel MCP (`docs/agent/workflow.md` step 8; skip
   when the change is documentation-only or otherwise non-application,
   as step 8 does). Investigate instead of proceeding on a stale or
   failed build. A staging failure blocks the promotion loop: open a
   fix PR to `dev` on a new branch from fast-forwarded `dev`,
   re-verify before pushing (`pnpm exec convex dev --once` if
   backend code changed, then `pnpm verify`, then `pnpm build`),
   with a body describing the failure and its fix, and — for UI
   fixes — before/after screenshots and a reviewer who views every
   screenshot, states which they viewed, critically judges the
   visual match, and loads `web-design-guidelines`. Get a fresh
   review until no blocking or in-scope findings remain,
   squash-merge it (verifying state and
   mergeability before and after, deleting the fix branch, and
   fast-forwarding `dev`), and re-confirm staging `READY` on the new
   `dev` head before continuing. Do not run `pnpm test:e2e:staging`
   unless the user asked.

## 5. Promotion review loop — until ready

Follow `docs/agent/workflow.md` ("dev → main promotion review loop")
exactly:

1. Fast-forward local `main` and `dev` first and verify
   `git merge-base dev origin/main` equals the `origin/main` tip,
   then open (or keep open) one promotion PR, `head: dev`,
   `base: main`, only after staging is `READY` (or staging is not
   applicable — documentation-only or otherwise non-application, as
   `docs/agent/workflow.md` step 8 skips). After every fix PR
   lands, update the promotion PR body with the new head SHA and
   contents, marking review and staging as pending — never leave a
   stale "clean" status on a new head. Record each review verdict
   and each staging result in the promotion PR body before acting on
   them (`docs/agent/workflow.md` promotion steps 2 and 5).
2. Fresh independent review of the **full cumulative**
   `origin/main...dev` diff (never a reused reviewer session). For UI
   changes in the diff, require the `web-design-guidelines` audit as
   in `docs/agent/workflow.md` promotion step 2 (the promotion PR
   body has no screenshot table; before/after screenshots belong to
   each fix PR's own body). Triage its findings as in §4.2 — fix
   blockers and in-scope should-fixes, defer out-of-scope or
   low-risk nits (recording what was deferred and why) — on a new
   `feature/<fix>` branch from fast-forwarded `dev`,
   as its own fix PR to `dev` following the main-list opening rules
   (re-verify before pushing — `pnpm exec convex dev --once` if
   backend code changed, then `pnpm verify`, then `pnpm build`;
   before/after screenshots for UI fixes, and a body describing each
   finding and its fix) with its own fresh review until no blocking
   or in-scope findings remain before squash-merging it — for UI
   fixes the reviewer views every
   screenshot, states which they viewed, critically judges the
   visual match, and loads `web-design-guidelines` — (verifying
   state and mergeability before and after, deleting the fix branch,
   and fast-forwarding `dev`).
3. If step 2 produced a fix PR, re-confirm staging `READY` on the
   new head (skipping when the change is documentation-only or
   otherwise non-application, as `docs/agent/workflow.md` step 8
   does). On a staging failure, re-enter the fix step — a new branch
   and fix PR as in step 2, with the staging failure itself as the
   trigger — rather than re-reviewing the same diff. If step 2 found
   nothing to fix, skip this and go straight to step 4. On success,
   re-review the promotion from scratch. Repeat until the promotion
   review has no blocking or in-scope findings remaining and staging
   is `READY` on the current head.
4. Hand the promotion PR to the human: report the PR URL, head SHA,
   staging result, and ready verdict, then stop. Never merge it —
   not locally, not via the API, not even when asked. The post-merge
   fast-forward of local `dev`/`main` and post-merge staging check
   follow in the next session, once the human has merged.

## Guardrails

- Evidence before claims: base every "passes / READY / ready" statement
  on the actual run, API response, or reviewer report just obtained.
- No new merge commits: feature/fix PRs squash-merge, the promotion
  is fast-forward-only. Never force-push `dev` or `main`; never
  delete `dev` or `main`.
- No plan files committed to the repo — the plan lives in the session
  and is restated in the PR body.
- If a review, staging check, or API call fails, fix or investigate
  and re-run — do not hand over a promotion that is not ready on its
  current head.
