---
name: manual-test
description: Give the human a manual QA checklist for a built change — every frontend page and flow to test by hand against staging, with context and steps for each. Use when the user asks "what should I test manually", "give me a manual test plan / QA checklist", "test PR #N manually", or similar after a build and promotion PR exist. Do not use to build or fix code, and do not use for writing or running automated E2E tests — those follow docs/agent/workflow.md and docs/agent/playwright.md.
---

# Manual test checklist

The user is about to test a finished change by hand, on staging,
against the current `dev` head. Produce a checklist derived from
what actually changed — nothing invented; flows already covered by
automated tests are marked as smoke checks only. The detailed rules live in the on-demand docs —
read them before the stage they govern, and do not duplicate them
here:

- Route structure and auth gating: `src/app/AGENTS.md`.
- Forgejo API mechanics (fetching the PR and its issues):
  `docs/agent/forgejo.md`.
- Verification order and staging: `docs/agent/workflow.md` steps 2, 8
  and the "dev → main promotion review loop".
- Playwright E2E, for what automation already covers:
  `docs/agent/playwright.md`.

## 1. Scope from the diff, not from memory

1. Identify the promotion PR (`dev` → `main`) — from the request, or
   find the open one via the Forgejo API. Verify `head: dev` and
   `base: main`; a feature PR (`base: dev`) is not the target, so
   ask for the promotion PR instead of silently hunting for one.
   Note its head SHA; the checklist is valid only for that revision.
   If no promotion PR is open yet, ask for the PR or branch instead
   of guessing.
2. Refresh before anything else: `git fetch --all`, then check out
   each of `main` and `dev` in turn and run `git pull --ff-only` on
   each, and verify `git merge-base dev origin/main` equals the
   `origin/main` tip and `dev`'s tip equals the PR head SHA from
   step 1 — a stale or diverged checkout silently produces the
   wrong diff range. On a SHA mismatch, restart from step 1 (the
   PR head moved) rather than diffing against a superseded revision.
3. Confirm the staging deployment for that pinned head SHA is
   `READY` (Vercel MCP, full SHA, per `docs/agent/workflow.md`
   step 8 — poll while it is pending before concluding it is
   failed) before presenting the checklist. If it is pending or
   failed, say so and do not present the checklist as testable.
   Then read the diff: `git diff origin/main...dev --stat`, then
   the full diff for frontend-affected files. Identify every
   change with a frontend-visible effect:
   - `src/app/**` — pages and routes (route groups are URL-invisible:
     `(welcome-area)/` is only `/`, `(member-area)/` is everything
     else; see `src/app/AGENTS.md`).
   - `src/components/**` — if a shared component changed, walk
     importers recursively (through intermediate components, hooks,
     and per-page context providers) until pages, and list each of
     those pages.
   - `src/utils/**`, `src/convex/**`, `src/app/globals.css`,
     `src/app/providers.tsx`, `src/proxy.ts`, `src/app/layout.tsx`,
     `src/app/manifest.ts`, `public/sw.js`, `next.config.ts` —
     including backend changes exercised through the frontend: a
     changed query or mutation is tested via the page or flow that
     calls it (e.g. a set-update change via the active-workout
     page), as well as loading/error states, realtime updates,
     theming, redirects, and push. Any other file with a
     UI-visible effect counts too.
4. Only stop with no checklist when no frontend surface exercises
   the changed behaviour (e.g. push scheduling, webhooks,
   migrations, internal bookkeeping) — say so plainly instead of
   padding with unrelated flows.
5. Fetch the linked issues' bodies **and comments** when the diff
   or PR body names them, so "expected" comes from the recorded
   acceptance criteria, not from inference.
6. Check what automation already covers: consult
   `docs/agent/playwright.md` and the relevant `e2e/` specs for the
   changed pages/flows. Record each item's **Coverage** as
   manual-only or already E2E-covered (see §3); E2E-covered items
   stay in the checklist only as brief smoke confirmations, listed
   after the manual-only items.

## 2. Prerequisites

State up front, once, what the user needs before starting:

- The staging deployment for the current `dev` head (only once it
  is `READY`). Giving the deployment ID or staging hostname in the
  chat checklist is fine — it is only shown to the user and helps
  them test. Never put those details in a PR body or any other
  repo-facing text.
- Accounts: a signed-in owner account, plus a second account where
  the flow involves following, live watching, comments, or likes.
  Signed-out behaviour where a route changed, and for any global
  auth/routing change (`src/proxy.ts`, `auth.protect()`,
  `src/app/layout.tsx`) that affects every route.
- Data setup per flow (e.g. an existing finished workout, a routine
  with sets, a followed user with an active workout).
- Viewports: mobile-first PWA — test at phone width first
  (390×844), then desktop. Light and dark mode, and the color
  identity if theming changed.

## 3. Checklist format

One item per page or flow, ordered manual-only first (core happy
path, then edges), with E2E-covered smoke checks last. Each item
has:

- **Page / flow** — name and route, e.g. "Post details — `/post/[postId]`".
- **Coverage** — manual-only, or already E2E-covered (smoke check
  only; see step 6).
- **Context** — what changed, why (issue link), and the behaviour
  being verified. One or two sentences.
- **Setup** — account(s), data, viewport/theme needed.
- **Steps** — numbered, concrete actions (tap/click, type, wait).
- **Look for** — the expected visible result, plus what must _not_
  happen (spinner forever, stale data, console errors).
- **Edge / negative** — empty state, missing data, second user,
  signed-out, refresh mid-flow — only cases the change touches.

Keep each item independently testable. Do not write umbrella items
like "test the home page" with no steps. Derive every "look for"
from the diff and the linked issue; if the expected behaviour is
genuinely ambiguous, mark the item "confirm with the author"
instead of asserting one.

## Guardrails

- Only changed behaviour. A guideline or E2E finding in untouched
  code is not a manual-test item for this PR.
- This checklist is pre-merge: the promotion PR is merged by the
  human only, after their manual pass. Never merge it yourself.
- Present the checklist in the chat; do not commit it to the repo.
- Do not claim the flows were tested — the human runs them. Do not
  run staging E2E yourself; that is automated verification, not
  this checklist.
- If the head moves after you write the checklist, regenerate it
  against the new head rather than patching it by hand.
