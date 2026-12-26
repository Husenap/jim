---
description: Run the AGENTS.md verification order for the current changes
---

Verify the current changes according to `AGENTS.md` ("Verification order").

1. Check what changed with `git status --short` and `git diff --stat`.
2. If `src/convex/**` changed, the backend needs schema sync via
   `pnpm exec convex dev`. Do **not** run it automatically: local dev
   targets the shared non-production Convex deployment, so it can affect
   other users. Ask the user to run it, or run it only if they confirm.
3. Run `pnpm verify` (typecheck + lint + format:check + vitest run). If it aborts on a
   modules-dir purge prompt in a non-TTY shell, use `CI=true pnpm verify` or
   run the local binaries directly (`./node_modules/.bin/tsc --noEmit`,
   `./node_modules/.bin/eslint .`, `./node_modules/.bin/prettier --check .`).
   If prettier fails on files you touched, fix formatting with `--write` on
   those files only. Do not fix lint errors in code you were not asked to
   change — report them instead.
4. Run `pnpm build` only when the change touches the app shell, build
   config, or when the user asks for it — it is slow and needs
   `SENTRY_AUTH_TOKEN` from `.env.sentry-build-plugin`.

Report each check that ran and its result, and explicitly say which
checks were skipped and why. Do not commit or push unless asked.
