# Agent workflow: branch → PR → review → merge → staging

On-demand reference for the standard change loop. The branch/merge
rules and failsafes live in the root `AGENTS.md` ("Branching &
deployment flow"); the Forgejo API mechanics live in
`docs/agent/forgejo.md`. This file is the sequence to follow for any
change, in order.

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
   evidence from the actual run output/logs, not on memory.
3. **Commit and push** the feature branch only, with a message that
   states what changed and how it was verified.
4. **Open a PR** via the Forgejo API (only when tasked to, or on
   explicit user instruction) with `base: dev` and a body describing
   the change and its verification. Read `docs/agent/forgejo.md`
   first. For user-visible UI changes, include before/after
   screenshots side by side in the PR body (an HTML table with both
   images, e.g. 340px wide) so the change is easy to compare: capture
   "before" from the unmodified `dev` version with the same seeded
   data as "after", and upload both as PR attachments
   (`POST .../issues/{index}/assets`) so they persist after the
   branch is deleted — don't embed relative repo paths, which 404.
   Screenshots are not committed to the repo.
5. **Get an independent review before merging.** Spawn a fresh
   `reviewer` subagent (never the agent that wrote the change) with
   the original brief, the diff range, and any prior findings. The
   reviewer is read-only and reports findings ranked by severity.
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
   or the E2E suite itself: wait 3 minutes for the staging deploy to
   propagate, then run the full `pnpm test:e2e:staging` once and
   report the result (pass count, exit code, and any warning counts
   that were the point of the change). Do not start this while any
   other Playwright run is active. Documentation-only or otherwise
   non-application changes skip this step.
