# Push notifications & Clerk webhook

On-demand reference. Read before editing `actions.ts`, `http.ts`,
`notifications.ts`, `pushNotifications.ts`, `public/sw.js`, or the
service-worker components. Producers `await` `sendNotification` inside the
mutation, so a `runAfter` throw rolls back the follow/comment/like/workout
itself — that invariant also appears in `src/convex/AGENTS.md`.

## Producer chain

- Mutations call the `sendNotification` helper (`notifications.ts`) →
  `ctx.scheduler.runAfter(delayMs ?? 0, internal.actions.sendNotification)` →
  `web-push` in `actions.ts` (`"use node"`). All current callers omit `delayMs`
  (delay is always 0) and enrich each subscription with `userId` before scheduling;
  the list is snapshotted at schedule time, so unsubscribing before the action runs
  doesn't prevent delivery, and the extra `userId` field rides inside the object
  passed to `web-push`. Only HTTP 410 cleans up subscriptions (via an un-awaited
  `ctx.runMutation`); other send errors are swallowed. `pushNotifications.subscribe`
  has no dedup and growth is unbounded; subscription data is `v.any() as
Validator<PushSubscription>` everywhere (schema, `pushNotifications.ts` ×3,
  `actions.ts` — 5 sites), so malformed entries crash
  `unsubscribe`/`removeInvalidSubscription`.
  Callers await the `sendNotification` helper, which returns the `runAfter`
  handle; every caller discards that handle, so scheduled jobs can't be recalled. `toggleFollow` has no self-follow guard
  (it can follow itself and notify itself; `addComment`/`toggleLike` only notify
  when acting on another user's workout) and is the only producer that silently
  returns when unauthenticated. SW registration only happens on the settings
  page, so the `no-cache` header only helps clients that visit Settings after a
  deploy. Client order is asymmetric: subscribe is browser-first then server
  (a server failure leaves the browser subscribed with nothing stored), while
  unsubscribe is server-first then browser (a browser failure leaves the UI on
  with nothing stored); registration is un-awaited and `getRegistration()` is
  singular, so a subscribed device can render “Enable” on first mount.

## Service-worker client edge cases

- The service-worker hook has no `try`/`catch` and
  no `Notification.permission` pre-check, so subscribe failures become unhandled
  rejections with nothing surfaced; it reads state only from `pushManager`, so
  server-side changes (e.g. a `deleteFromClerk` purge) are invisible to the UI. The
  `userId` enrichment is load-bearing only for 410 cleanup — omit it and the
  un-awaited cleanup calls `getX(undefined)`. The frontend subscribes with
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY` while delivery reads non-prefixed
  `VAPID_PRIVATE_KEY`/`VAPID_PUBLIC_KEY` from the Convex env; a missing or
  mismatched backend key fails silently (the action catches only 410, no logging).

## Clerk webhook

- `POST /clerk-users-webhook` in `http.ts` (svix-verified); handles
  only `user.created`/`user.updated`/`user.deleted` (others are `console.log`-ignored).
  `validateRequest` checks the secret first (missing → the caller returns 500),
  then constructs `Webhook` inside a `try` (bad/missing headers or signatures
  return 400); a `runMutation` throw propagates for Clerk to retry. Idempotency: the `svix-id` is passed as
  `eventId` into `upsertFromClerk`/`deleteFromClerk`, which record it in the
  `webhookEvents` table in the same transaction as the apply (a failed apply
  rolls the marker back; a repeat delivery is a no-op). The marker table
  is pruned daily by `crons.ts` (`users.pruneWebhookEvents`, batched at
  500 rows) to markers older than 7 days — long past Clerk's retry window. `upsertFromClerk`
  validates the Clerk payload with a real object validator (id required,
  username/first_name/last_name/image_url optional/nullable), preserves
  `pushSubscriptions` on patches and initialises it to `[]` only on insert.
  `deleteFromClerk` is idempotent for unknown ids and cascades via
  `purgeUserData` + `clearFollowEdges` before deleting the user row, so no
  orphaned workouts/comments remain. First-query
  race: Clerk issues a session before the webhook upsert lands, so `getCurrentUser`
  returns `null` and non-throwing callers silently return empty while mutations
  in that window are lost or throw (reactive queries self-heal once it lands).
