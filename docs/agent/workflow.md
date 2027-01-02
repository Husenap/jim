# Agent workflow: branch → PR → review → merge → staging

On-demand reference for the standard change loop. The branch/merge
rules and failsafes live in the root `AGENTS.md` ("Branching &
deployment flow"); the Forgejo API mechanics live in
`docs/agent/forgejo.md`. This file is the sequence to follow for any
change, in order.

0. **Plan before implementing — larger changes only.** Skip (or keep
   to one line) for small, well-specified fixes: a single bug with a
   clear repro, a one-file fix, or a P0/P1 item whose acceptance is
   already pinned by its issue. Plan first for new features (P2/P3),
   schema or cross-domain changes, or anything whose acceptance
   criteria or design is not already settled in the issue or in
   `plan.md` (e.g. #25's local-only vs. synced decision).
   - **Fetch, don't guess.** Read the issue body and comments via
     the Forgejo API (see `docs/agent/forgejo.md`) and check its
     gates and linked issues in `plan.md`. If a decision is not
     already recorded, ask — do not invent acceptance criteria,
     data-model, ownership, or sync behaviour.
   - **State it.** Goal, acceptance criteria (observable, including
     negative cases), the affected surface (`src/convex/…`,
     `src/utils/workout/…`, `src/components/…`, `src/app/…`;
     schema/index changes; E2E scope), and open questions. The plan
     lives in the session and is restated in the PR body (step 4) —
     do not commit plan files.
   - **Pick test seams first.** For `src/convex/` and `src/utils/`
     work, name where each test goes (`convex-test` / Vitest, at the
     handler or exported function — behaviour, not internals or
     mocks) before writing code. Frontend-only work names its check
     instead (a targeted Playwright project, or the screenshot set
     for step 4) rather than forcing a unit test.
   - **Slice vertically.** Break the work into tracer-bullet slices,
     one end-to-end behaviour each, ordered by dependency. Work
     each slice red → green: failing test first, then the smallest
     change that passes it, run that slice's test before moving
     on. One commit per slice where sensible. If a slice surfaces
     an invariant or decision the plan did not cover, stop and
     re-plan instead of expanding the slice silently.

1. **Branch.** Fast-forward `dev`, then work on a new
   `feature/<feature>` branch. Never develop directly on `dev` or
   `main`, never merge or push to either locally. Whenever `dev` moves
   underneath the feature, rebase the feature onto `dev` (never merge
   `dev` into the feature) so the history stays linear.
2. **Build and verify locally.** If backend code changed, sync with
   `pnpm exec convex dev` first. Then `pnpm verify` (typecheck +
   lint + format:check + unit tests) and `pnpm build`. For E2E
   changes, verify with targeted projects first
   (`pnpm exec playwright test --project=…`) and never run two
   Playwright invocations concurrently — they share the Clerk/Convex
   deployment and purge each other's test users. Base every claim on
   evidence from the actual run output/logs, not on memory. For
   frontend changes, audit the diff with the `web-design-guidelines`
   skill before opening a PR (see `docs/agent/frontend-skills.md`);
   fix its findings first — the independent review in step 5 repeats
   the audit.
3. **Commit and push** the feature branch only, with a message that
   states what changed and how it was verified.
4. **Open a PR** via the Forgejo API (only when tasked to, or on
   explicit user instruction) with `base: dev` and a body describing
   the change and its verification. Read `docs/agent/forgejo.md`
   first. For frontend (UI) PRs, always include before/after
   screenshots side by side in the PR body (an HTML table with both
   images, e.g. 340px wide) so the change is easy to compare: capture
   with the permanent local-only screenshot specs (`pnpm test:shots`,
   `e2e/shots.spec.ts` / `rich-shots.spec.ts` / `menu-shots.spec.ts` /
   `bodyweight-modal-shots.spec.ts` —
   see `docs/agent/playwright.md`), "before" from the unmodified `dev`
   version with the same seeded data as "after", and upload both as PR attachments
   (`POST .../issues/{index}/assets` — multipart field named
   `attachment`, see `docs/agent/forgejo.md`) so they persist after
   the branch is deleted — don't embed relative repo paths, which 404. Screenshots are not committed to the repo.
   Layout: one table per surface, two columns × two rows — light
   before/after on the first row, dark before/after on the second —
   so each theme is compared side by side. Every screenshot in a
   table must use the same viewport, resolution, and device scale
   factor (e.g. 390×844 for mobile), so before and after are the
   same size. Every `<img>` pins only `width` (e.g.
   `<img src="..." width="340" alt="...">`, matching PR #231) and
   never `height`: pinning both distorts the aspect ratio in
   Forgejo's rendering, so the browser stretches the images
   vertically. Same resolution is what keeps before and after
   matching, not pinned heights.
   Whenever the change (or its fixes) moves after the PR is opened,
   re-capture the "after" screenshots and update the PR body to the
   latest version — a PR must never show stale after-screenshots
   from an earlier revision.
5. **Get an independent review before merging.** Spawn a fresh
   `reviewer` subagent (never the agent that wrote the change) with
   the PR URL (so the reviewer can fetch the PR itself), the
   original brief, the diff range, and any prior findings. For UI
   PRs, explicitly require the reviewer to view every before/after
   screenshot embedded in the PR body and critically judge the
   visual match, stating which screenshots they viewed. For UI PRs,
   also require the reviewer to load the `web-design-guidelines` skill
   and audit the changed frontend files (see
   `docs/agent/frontend-skills.md`). The reviewer is read-only and
   reports findings ranked by severity.
   Fix blocking findings (amend or add commits, force-push with
   `--force-with-lease`) and get a fresh review if the fix is
   substantive. Merge only when there are no blocking issues.
6. **Merge only on explicit user instruction**, one PR at a time —
   never a local merge. Feature PRs merge via the Forgejo API with
   `{"Do": "squash"}`. The `dev` → `main` promotion is human-only
   (failsafe): a human merges it in the hosting interface using the
   fast-forward-only merge option — never via the API. Fast-forward-only
   merge must be enabled in the repo's Merge Options. No new merge
   commits, so `main` and `dev` always share identical history.
   Verify the PR state and mergeability _before_ merging and stop on
   any error or conflict instead of forcing it; verify the state
   again after.
7. **Clean up.** Auto-delete of the source branch is off, so delete
   the feature branch manually (remote and local), then fast-forward
   `dev`. Feature PRs only — a promotion's source is `dev`, which is
   never deleted.
8. **Post-merge staging.** When the change affects the application
   or the E2E suite itself: confirm the staging deploy for the
   post-merge `dev` head is `READY` via the Vercel MCP
   (`get_git_deployment_context` to discover the project and its
   team, then `list_deployments` filtered by the full post-merge
   `dev` head SHA — the squash-merge commit on `dev`, not the
   feature-branch tip — optionally also by `branch: dev` / preview
   target). Prerequisite: authenticate the MCP with
   `opencode mcp auth vercel` if it prompts. Poll every ~15
   seconds for up to 5 minutes (deployments have been observed to
   finish in ~30 seconds). If no deployment appears for the SHA, or
   it ends `ERROR`, `CANCELED`, or `BLOCKED`, stop and investigate
   — do not run E2E against a stale build. If the MCP is
   unauthenticated or unavailable, stop and investigate the
   deployment directly rather than running E2E blind. Then run the
   full `pnpm test:e2e:staging` once and report the result (pass
   count, exit code, and any warning counts that were the point of
   the change) **only if the user explicitly asked for a staging E2E
   run** — never run it by default, after a push, or "just to check"
   (staging burns Vercel Fluid CPU and CDN requests; see
   `docs/agent/playwright.md`).
   Do not start this while any other Playwright run is active.
   Documentation-only or otherwise non-application changes skip this
   step.

## dev → main promotion review loop

Standard for every `dev` → `main` promotion PR. The loop runs until
no blocking or in-scope findings remain after the triage in step 3 —
then it is handed to a human to merge (see the guardrails below). Each round is a fresh, independent review: never
reuse a prior reviewer session, and never let the agent that wrote the
change review its own work.

1. **Open (or keep open) one promotion PR** with `head: dev`,
   `base: main`, only after step 8 (staging deploy `READY`; a staging
   E2E pass only if the user asked for one). Read
   `docs/agent/forgejo.md` first. The PR stays open across rounds;
   landing fixes on `dev` grows its diff automatically. After every
   fix PR lands on `dev`, update this PR's description with the new
   head SHA and contents, marking review and staging as pending —
   the full update with the staging result and review verdict
   happens after steps 5 and 2, so a new head never shows a stale
   "clean" status.
   Before
   opening or reviewing, fetch and fast-forward both local `main`
   and `dev` (`git fetch --all`, then check out each branch in turn
   and run `git pull --ff-only`) and verify that
   `git merge-base dev origin/main` equals the `origin/main` tip —
   a stale or diverged local checkout can silently produce the
   wrong diff range.
2. **Independent review.** Spawn a fresh `reviewer` subagent
   (read-only) with the promotion brief, the `origin/main...dev`
   diff range, and any prior findings. It reports findings ranked by
   severity (blocker / should-fix / nit). For UI changes in the diff,
   require the `web-design-guidelines` audit as in step 5 above.
   Base the next step only on that report plus fresh evidence — not
   on memory of earlier rounds.
   Update the promotion PR description with the verdict (and the
   staging result from step 5 of this loop) before acting on the findings.
3. **Triage the findings critically — fix blockers and in-scope
   should-fixes; defer the rest.** Fix blockers always, should-fixes
   when they are in the cumulative diff and within the goal, and
   nits only when trivial and in the changed code. Record what was
   deferred and why in the promotion PR description. Guideline/audit
   findings in untouched code are out of scope — do not churn code
   the change did not touch. Work on a new `feature/<fix>` branch cut
   from fast-forwarded `dev`. Never push fixes straight to `dev` or
   `main`, and never cherry-pick them onto `main`. Re-verify before
   pushing: `pnpm exec convex dev` if backend code changed, then
   `pnpm verify` and `pnpm build`.
4. **Fix PR to `dev`.** Open a PR with `base: dev` describing each
   finding and its fix (opening rules, including before/after
   screenshots for UI fixes, follow the main list's step 4 above).
   Give the fix PR
   its own fresh independent review, to the same standard as step 2.
   "Ready" means no blocking or in-scope findings remain after the
   triage in step 3: if the review reports any, amend the fix branch
   and get another fresh review — repeat until ready. Then merge it
   to `dev` one PR at a
   time, squash-merged via the API (`{"Do": "squash"}`), after
   verifying state and mergeability before _and_ after, and only with
   the user's explicit instruction for that merge (see guardrails).
   Delete the fix branch (remote and local) afterwards and
   fast-forward local `dev`.
5. **Re-stage, then re-enter: step 2 on success, the fix phase on
   failure.** After the fix PR lands on
   `dev`, re-run step 8 if the change affects the
   application or the E2E suite (deploy `READY` check always; staging
   E2E only if the user asked for one). Record the staging result in
   the promotion PR description. A failed staging run re-enters the
   fix phase — a feature branch and fix PR as in steps 3–4 — with the
   staging failure itself as the trigger, not a reviewer finding.
   Once step 8 is done (or not applicable), have a fresh
   independent reviewer review the
   promotion PR's current diff from scratch. Repeat steps 3–5 until
   the promotion review has no blocking or in-scope findings
   remaining.
6. **Hand off for the human merge.** When the promotion review is
   ready **and** step 8 is done on the current `dev` head (deploy
   `READY`, plus a staging E2E pass if the user asked for one),
   report the PR URL, head SHA, and the ready verdict, and stop. The
   human merges it in the hosting interface, fast-forward-only. Then
   run the Post-main-merge sync below (local fast-forward, merge
   verification, Forgejo/plan.md reconciliation) and run post-merge
   staging (step 8) if applicable.

Guardrails this loop does **not** change:

- **Never merge `dev` into `main` — failsafe, no exceptions.** Not
  locally, not via the Forgejo API, even when asked. Opening the
  promotion PR is fine; merging it is human-only.
- Merging a fix PR to `dev` via the API still needs the user's
  explicit instruction for that merge — starting a loop run does not
  grant a blanket licence to merge fix PRs autonomously (unless the
  user explicitly authorized the entire loop run up front). Never
  force-push `dev` or `main`, and never delete `dev` or `main`
  branches.
- A review round with no blocking or in-scope findings remaining
  (deferred findings recorded per step 3) is the only exit from the
  loop: do not merge the promotion early "because it looked ready
  before".

## Post-main-merge sync

Run this whenever the user says they have merged a PR to `main`
(human merge, fast-forward-only — see the failsafe above). The agent
never performs the merge itself; this is the verification and
bookkeeping that follows it. Do not skip it because the promotion
already passed review and staging — review and staging were checked
on `dev`, and the merge itself still needs confirming.

1. **Update the local repo.** `git fetch origin dev main`, then check
   out each branch in turn and `git pull --ff-only` (never merge,
   rebase, or force-push `dev`/`main`). Verify that `main` is an
   ancestor of `dev` (`git merge-base dev origin/main` equals the
   `origin/main` tip) and that the working tree is clean. A
   `dev`-ahead-of-`main` gap is legitimate when follow-up PRs have
   landed on `dev` after the promotion — verify against the
   promotion's `merge_commit_sha` in step 2 instead. If the
   histories have diverged, stop and report — do not paper over it
   with a merge.
2. **Verify the merge actually landed.** Fetch the promotion PR via
   the Forgejo API (`GET .../pulls/{index}`): `state: closed`,
   `merged: true`, and `merge_commit_sha` present and equal to the
   `origin/main` tip (unless a later promotion has since moved
   `main` — then report that). `merge_commit_sha` is authoritative:
   the API's `head` field reflects the branch's _current_ tip, not
   the merge-time snapshot, so do not check against it. The
   `merge_commit_sha` is the `dev` head that was promoted, which may
   already include follow-up PRs merged to `dev` after the feature
   PR — it is not necessarily the feature PR's squash commit.
   Spot-check the promotion's claims against the code at that tip —
   e.g. installed versions (`package.json` holds only ranges;
   installed versions live in `pnpm-lock.yaml` or `pnpm list
--depth=0`), files that were deleted or moved, absence of
   anything the PR says was removed. Base every claim on evidence
   from the actual run, not on the PR body alone.
3. **Audit Forgejo and reconcile.** Read `docs/agent/forgejo.md`
   first. If the credential store is missing or an API call returns
   401/403, stop and ask the user to refresh the token — do not
   guess at partial state. Then fetch every milestone
   (`GET .../milestones?state=all&limit=50`, paginating via
   `page=`/`Link: rel="next"` if needed), every open issue
   (`GET .../issues?state=open&limit=50`, same pagination — drop
   `no_pr`: it does not filter PRs on this instance, so filter out
   entries whose `pull_request` field is a non-null object; real
   issues carry `pull_request: null`), and the recently closed
   issues (`GET .../issues?state=closed&limit=50`, same filter).
   Reconcile against the code at the `main` tip:
   - Close a milestone (`PATCH .../milestones/{id}` with
     `{"state": "closed"}`, then verify) only when it has zero open
     issues and its work is landed. An open milestone with open
     issues stays open; a closed milestone with open issues is an
     error to report, not to silently fix.
   - Close an issue only when the merged code actually resolves it
     (a `Closes #…` link in a merged PR normally does this already —
     verify rather than re-closing). Never close an issue whose
     work remains, and never move or relabel an issue just because
     its phase finished. Parked, unmilestoned issues stay open and
     unmilestoned until the user decides otherwise.
   - Scan open issue bodies for references to the landed phase
     (phase number, closed issue numbers, milestone URL); update a
     body only when it is now factually wrong, and only via the API
     when tasked.
4. **Update `docs/agent/plan.md`.** Bump the "Status snapshot"
   re-verified date; mark the phase row "✅ Done and promoted to
   `main`" with the promotion PR number and its `merge_commit_sha` (the
   `dev` head promoted to `main`, which may include follow-up PRs — not
   the feature PR's squash commit into `dev`, which is already recorded
   when it lands); refresh the
   version table only if the promotion changed installed versions,
   noting the new check date. Fix other stale notes found in the
   audit (e.g. a milestone described as "closure pending") in the
   same pass, and record anything deferred instead of leaving it
   implicit.
5. **Land the bookkeeping as a normal change.** Docs edits go on a
   `feature/<feature>` branch cut from fast-forwarded `dev`, with
   the full gate (`pnpm verify` — format/lint included — and
   `pnpm build` if anything non-docs changed), pushed, opened as a
   PR to `dev`, independently reviewed, and merged only on the
   user's explicit instruction. Forgejo milestone/issue updates are
   direct API actions and do not need a PR, but report them
   alongside the PR so the two stay traceable. Do not fold the
   post-merge bookkeeping into an unrelated feature branch.
6. **Report.** State the local `main`/`dev` tips, the verified PR
   state, which milestones were closed (or confirmed already
   correct), which issues were verified closed/open, and what was
   left untouched and why. No staging E2E run is implied by this
   sync — that still requires the user's explicit request (step 8,
   which also covers the deploy-`READY` check).
