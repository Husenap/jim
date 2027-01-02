# Forgejo PR & issue procedure

On-demand reference. Read before creating or merging a PR, or filing/closing an
issue. The credential-store pointer and least-privilege scopes live in the root
`AGENTS.md` ("Forgejo API"); the `dev` → `main` merge failsafe lives in its
"Branching & deployment flow" section.

- Creating PRs via the API is fine when tasked: feature PRs use `base: dev`;
  the `dev` → `main` promotion PR is opened only after staging passes.
  Put `Closes #<issue>` in the PR body only when the PR actually resolves
  that issue (Forgejo closes it on merge); never invent issue links.
- Editing an open PR's title/body via the API: `PATCH .../pulls/{index}`
  with `{"title": ..., "body": ...}` — used to keep the promotion PR
  description current as fixes land on `dev`.
- Uploading screenshots/attachments to a PR: `POST .../issues/{index}/assets?name=<filename>`
  with `multipart/form-data`, the file in the form field named **`attachment`**
  (not `file` — a wrong field name returns HTTP 500 `{"message":"http: no such
file"}`, a Go `FormFile` miss, not a storage error). Reliable form:
  `curl -H "Authorization: token $FORGEJO_TOKEN" -F "attachment=@path;type=image/png" "<api>/repos/{owner}/{repo}/issues/{index}/assets?name=<filename>"`.
  The response's `browser_download_url` (`/attachments/{uuid}`) is what goes
  into the PR body's HTML image table. Upload to the PR's issue index; this
  works the same for regular issues.
- Merging via the API (`POST .../pulls/{index}/merge`) is allowed only on
  explicit user instruction, never autonomously — and **never** for a PR
  with `base: main` (the `dev` → `main` promotion; see the failsafe rule
  above). Merge one PR at a time in the agreed order, verify each PR's
  state/mergeability before merging it, and stop on any error or conflict
  instead of forcing it.
- Merge styles keep history linear (no new merge commits): feature PRs use
  `{"Do": "squash"}` via the API (see above); the promotion is merged
  **only by a human in the hosting interface**, using the
  fast-forward-only merge option — never via the API, even though its
  API form is `{"Do": "fast-forward-only"}`. Fast-forward-only merge
  must be enabled in the repo's Merge Options (admin setting) for the
  human to pick it. `Do` is case-sensitive. Auto-delete of the source branch after merging is
  off by design — agents delete feature branches explicitly, and it
  must never delete `dev` or `main` on a promotion.
- Issues may be created/closed via the API when tasked; close only issues
  that are actually resolved.
- Milestones: closing is `PATCH .../milestones/{id}` with `{"state": "closed"}`.
  Use it only for a milestone with zero open issues whose work is actually
  landed (see "Post-main-merge sync" in `docs/agent/workflow.md`); verify the
  milestone state after. Listing all milestones is
  `GET .../milestones?state=all&limit=50` — the response's `open_issues` /
  `closed_issues` counts are the audit signal.
- Every issue must carry at least one label — never file an unlabelled
  issue. Pass `labels` as **label ids (integers), not names**, in the
  create request: name-based creates fail with HTTP 422
  (`cannot unmarshal string into Go struct field CreateIssueOption.labels
of type int64`). To fix one afterwards, `POST .../issues/{index}/labels`
  with `{"labels": [...]}` — ids there too. The full set (repo labels
  page: `GET .../labels`):

  | Id  | Label              | Use for                                                                   |
  | --- | ------------------ | ------------------------------------------------------------------------- |
  | 1   | `bug`              | Something isn't working (incl. pinned behaviours in the E2E suite).       |
  | 4   | `enhancement`      | New feature or request.                                                   |
  | 2   | `documentation`    | Improvements or additions to documentation (not code behaviour).          |
  | 3   | `duplicate`        | Already covered by another issue — link it in the body and close.         |
  | 9   | `wontfix`          | Decided not to be worked on.                                              |
  | 7   | `invalid`          | Not a bug / not actionable as filed.                                      |
  | 8   | `question`         | Needs further information before it can be acted on.                      |
  | 6   | `help wanted`      | Extra attention needed (e.g. blocked on the user or an external service). |
  | 5   | `good first issue` | Suitable for a newcomer.                                                  |

  Combine when they fit (e.g. `bug` + `documentation` for a wrong doc
  describing broken behaviour); don't default everything to `bug` or
  `enhancement`.
