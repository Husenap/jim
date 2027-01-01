# Environment variables

On-demand reference. Read before adding a `process.env.*` read or
debugging a "not set" error. Every variable is listed once; the two
rules that decide placement are:

- **`NEXT_PUBLIC_*` is inlined into the client bundle at build time.**
  It must be set in `.env.local` (local) or the hosting environment
  (Vercel, for the deploy). Setting it only in the Convex deployment
  env does nothing for the frontend.
- **Backend-only variables run inside Convex** (`auth.config.ts`,
  `http.ts`, `actions.ts`, mutations/queries). They must be set in the
  Convex deployment's environment (Convex dashboard), not only in
  `.env.local`.

## Frontend / Next.js (`.env.local` or Vercel env)

| Variable                            | Required        | Read by                                               | Notes                                                                                                 |
| ----------------------------------- | --------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_CONVEX_URL`            | Yes             | `src/app/providers.tsx`                               | URL of the Convex deployment. Missing → import-time throw naming the var.                             |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes             | `src/app/providers.tsx`                               | Clerk publishable key. Missing → import-time throw naming the var.                                    |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`      | Yes (push)      | `src/components/service-worker/use-service-worker.ts` | VAPID public key used for the browser subscription. Must match the Convex `VAPID_PUBLIC_KEY`.         |
| `CONVEX_DEPLOYMENT`                 | Yes (local dev) | `convex dev` / Convex CLI                             | Selects the deployment the CLI syncs to (the shared non-production deployment). Not read by app code. |
| `ALLOWED_DEV_ORIGIN`                | No              | `next.config.ts`                                      | `allowedDevOrigins` for local dev. Defaults to `localhost`; a single string, no comma-splitting.      |

## Convex deployment env only (Convex dashboard)

| Variable                  | Required   | Read by                     | Notes                                                                                                                                     |
| ------------------------- | ---------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `CLERK_JWT_ISSUER_DOMAIN` | Yes        | `src/convex/auth.config.ts` | Clerk issuer domain. Missing → throw naming the var at deployment time.                                                                   |
| `CLERK_WEBHOOK_SECRET`    | Yes        | `src/convex/http.ts`        | Svix signing secret for `POST /clerk-users-webhook`. Missing → webhook returns 500.                                                       |
| `VAPID_PUBLIC_KEY`        | Yes (push) | `src/convex/actions.ts`     | Must match `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.                                                                                                |
| `VAPID_PRIVATE_KEY`       | Yes (push) | `src/convex/actions.ts`     | Missing → the send action throws before delivery; a mismatched pair fails per-subscription (logged, other subscriptions still delivered). |

`CONVEX_CLOUD_URL` and `CONVEX_SITE_URL` are injected by Convex itself
(see `src/convex/_generated/server.d.ts`); do not set them manually.

## Provided automatically — never set

- `VERCEL` / `VERCEL_URL` — set by Vercel; `src/proxy.ts` and
  `src/app/layout.tsx` use them for `authorizedParties` and the
  default metadata URL.
- `NODE_ENV` — set by Next.js.

## Test-only (not app runtime)

`CLERK_SECRET_KEY` (E2E auth helpers), `CLERK_PUBLISHABLE_KEY`,
`CLERK_TESTING_TOKEN`, `CLERK_FAPI` (Playwright Clerk testing mode),
`CI`, and the `E2E_*` names: `E2E_HOST_ID`, `E2E_STAGING`,
`E2E_STAGING_BASE_URL`, `E2E_OWNER_EMAIL`, `E2E_SPECTATOR_EMAIL`.
Screenshot specs also read `SHOTS`, `SHOTS_DIR`, and `SHOTS_DARK`.
See `docs/agent/playwright.md`.

## Failure behaviour

Missing required variables fail with a message naming the variable
and where it belongs, rather than crashing cryptically: import-time
throws in `src/app/providers.tsx` (frontend) and
`src/convex/auth.config.ts` (Convex), a 500 from the webhook when
`CLERK_WEBHOOK_SECRET` is unset, and a throw from the push action
when VAPID keys are missing (a mismatched pair fails per-subscription
instead, logged in `src/convex/actions.ts`).
