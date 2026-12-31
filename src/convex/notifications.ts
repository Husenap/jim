import { internal } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import type { PushSubscription } from "@/convex/types";
import { MutationCtx } from "@/convex/types";

/** Structural check mirroring `PushSubscriptionWithUserValidator` in
 * `schema.ts`. Stored `pushSubscriptions` are `v.any()` and may hold
 * legacy malformed entries predating the shape check; producers spread
 * them verbatim, so without this filter a single bad entry fails the
 * strict action validator at `runAfter` time and poisons the whole
 * batch (including the 410/404 cleanup path, which never runs).
 * Deliberately only as strict as the validator — key lengths, scheme,
 * etc. are `assertSubscriptionShape`'s job at subscribe time. Convex
 * `v.object` rejects unknown properties, so the key sets are checked
 * exactly, at both levels. `userId` is checked as a non-empty string
 * only: ids are opaque, and every producer overwrites it with a
 * genuine `_id` before calling this helper. */
export function isWellFormedSubscription(
  subscription: unknown,
): subscription is PushSubscription & { userId: Id<"users"> } {
  if (typeof subscription !== "object" || subscription === null) return false;
  const entry = subscription as Record<string, unknown>;
  const keys = entry.keys as Record<string, unknown> | null | undefined;
  const hasOnlyKeys = (obj: Record<string, unknown>, allowed: string[]) =>
    Object.keys(obj).every((key) => allowed.includes(key));
  return (
    hasOnlyKeys(entry, ["endpoint", "expirationTime", "keys", "userId"]) &&
    typeof entry.endpoint === "string" &&
    typeof entry.userId === "string" &&
    entry.userId.length > 0 &&
    typeof keys === "object" &&
    keys !== null &&
    hasOnlyKeys(keys, ["p256dh", "auth"]) &&
    typeof keys.p256dh === "string" &&
    typeof keys.auth === "string" &&
    (entry.expirationTime === undefined ||
      entry.expirationTime === null ||
      typeof entry.expirationTime === "number")
  );
}

export async function sendNotification(
  ctx: MutationCtx,
  subscriptions: (PushSubscription & { userId: Id<"users"> })[],
  payload: {
    title: string;
    body?: string;
    icon?: string;
    path?: string;
  },
  delayMs?: number,
) {
  const validSubscriptions = subscriptions.filter(isWellFormedSubscription);
  if (validSubscriptions.length !== subscriptions.length) {
    console.error(
      "Dropping malformed push subscription(s) before scheduling",
      subscriptions.length - validSubscriptions.length,
    );
  }
  if (validSubscriptions.length <= 0) return;

  // A scheduling failure must not roll back the originating mutation:
  // log and swallow instead of propagating the runAfter error.
  try {
    await ctx.scheduler.runAfter(
      delayMs ?? 0,
      internal.actions.sendNotification,
      {
        subscriptions: validSubscriptions,
        payload: JSON.stringify(payload),
      },
    );
  } catch (e) {
    console.error("Failed to schedule push notification", e);
  }
}
