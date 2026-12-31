# Push notifications & Clerk webhook

On-demand reference. Read before editing `actions.ts`, `http.ts`,
`notifications.ts`, `pushNotifications.ts`, `public/sw.js`, or the
service-worker components. Producers `await` `sendNotification` inside the
mutation; the helper wraps `runAfter` in try/catch and logs failures, so a
scheduling failure no longer rolls back the follow/comment/like/workout
itself.

## Producer chain

- Mutations call the `sendNotification` helper (`notifications.ts`) →
  `ctx.scheduler.runAfter(delayMs ?? 0, internal.actions.sendNotification)` →
  `web-push` in `actions.ts` (`"use node"`). All current callers omit `delayMs`
  (delay is always 0) and enrich each subscription with `userId` before scheduling;
  the list is snapshotted at schedule time, so unsubscribing before the action runs
  doesn't prevent delivery, and the extra `userId` field rides inside the object
  passed to `web-push`. HTTP 410 and 404 clean up subscriptions via an awaited
  `ctx.runMutation` (guarded per-subscription so one failure cannot abort
  delivery to the rest); other send errors are logged. The action validates
  the VAPID env keys up front and throws before any delivery attempt.
  `pushNotifications.subscribe` dedups on endpoint + keys (ignoring
  `expirationTime`) before appending, then caps the list at 10 by dropping
  the oldest. Before scheduling, the helper filters the list through
  `isWellFormedSubscription` (`notifications.ts`), which mirrors the
  action validator's exact key sets (extra properties count as malformed,
  since Convex `v.object` rejects them) and drops-and-logs bad entries —
  a single legacy malformed stored entry must not fail `runAfter`
  validation for the whole batch and strand the 410/404 cleanup. The schema field and `removeInvalidSubscription` stay
  `v.any() as Validator<PushSubscription>` deliberately (legacy malformed
  stored entries must remain patchable/removable); `subscribe`/`unsubscribe`
  and the action use the real `PushSubscriptionValidator` (with an extended
  `{...subscription, userId}` validator for the action). `subscribe`/
  `unsubscribe` additionally assert their argument's shape before any DB
  read, and `isSameSubscription` optional-chains `endpoint`/`keys`, so a stored
  entry or cleanup argument missing those — or a `null`/`undefined` entry or
  argument — no longer throws.
  Callers await the `sendNotification` helper, which returns `void`; scheduled
  jobs can't be recalled. `toggleFollow` throws when unauthenticated and
  rejects self-follow (`addComment`/`toggleLike` only notify when acting on
  another user's workout). SW registration only happens on the settings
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
  `userId` enrichment is load-bearing only for 410/404 cleanup — omit it and
  the cleanup calls `getX(undefined)`. The frontend subscribes with
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY` while delivery reads non-prefixed
  `VAPID_PRIVATE_KEY`/`VAPID_PUBLIC_KEY` from the Convex env; a missing or
  mismatched backend key makes the action throw up front, before delivery.

## Clerk webhook

- `POST /clerk-users-webhook` in `http.ts` (svix-verified); handles
  `user.created`/`user.updated`/`user.deleted` and `user.merged` (others
  are `console.log`-ignored). `user.merged` carries no top-level `data.id`:
  `data.user` is the survivor and `data.deleted_user` the removed account,
  so the handler purges only `deleted_user` via `deleteFromClerk` — the
  survivor is synced by the separate `user.updated` delivery Clerk also
  sends for a merge. The `user.deleted` delivery for the same removed
  account is a distinct event that arrives in either order; the
  already-deleted tombstone in `deleteFromClerk` makes the second
  delivery a no-op. The `data.id`/`deleted_user.id` shape guards (non-empty
  strings) reject signed but malformed payloads with 400 instead of
  throwing (500) into a Clerk retry loop.
  `validateRequest` checks the secret first (missing → the caller returns 500),
  then constructs `Webhook` inside a `try` (bad/missing headers or signatures
  return 400); a `runMutation` throw propagates for Clerk to retry. Idempotency: the `svix-id` is passed as
  `eventId` into `upsertFromClerk`/`deleteFromClerk`, which record it in the
  `webhookEvents` table in the same transaction as the apply (a failed apply
  rolls the marker back; a repeat delivery is a no-op). The marker table
  is pruned daily by `crons.ts` (`users.pruneWebhookEvents`, batched at
  500 rows) to markers older than 7 days — long past Clerk's automatic
  retry window (~32 hours); a manual dashboard replay older than 7 days
  would find no marker or tombstone and throw, a pre-existing exposure
  shared with the delivery markers. `upsertFromClerk`
  validates the Clerk payload with a real object validator (id required,
  username/first_name/last_name/image_url optional/nullable), preserves
  `pushSubscriptions` on patches and initialises it to `[]` only on insert.
  `deleteFromClerk` cascades via `purgeUserData` + `clearFollowEdges`
  before deleting the user row, so no orphaned workouts/comments remain.
  It checks the `eventId` marker first (an already-applied delete is a
  no-op even once the user row is gone), then the already-deleted
  tombstone (a second distinct delivery — e.g. `user.deleted` after
  `user.merged` — for an already-purged id is also a no-op), then
  throws for an unknown id without consuming the marker: the webhook
  surfaces 500 so Clerk retries until the user row lands instead of a
  200 ending delivery and leaving a zombie profile when a late
  `user.created` arrives. The tombstone is recorded in the same
  transaction as the purge and cleared if the id is upserted again. First-query
  race: Clerk issues a session before the webhook upsert lands, so `getCurrentUser`
  returns `null` and non-throwing callers silently return empty while mutations
  in that window are lost or throw (reactive queries self-heal once it lands).
