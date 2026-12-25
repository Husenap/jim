# Forgejo PR & issue procedure

On-demand reference. Read before creating or merging a PR, or filing/closing an
issue. The credential-store pointer and least-privilege scopes live in the root
`AGENTS.md` ("Forgejo API"); the `dev` → `main` merge failsafe lives in its
"Branching & deployment flow" section.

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
