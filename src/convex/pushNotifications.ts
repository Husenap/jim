import { internalMutation, mutation, query } from "@/convex/functions";
import { PushSubscriptionValidator } from "@/convex/schema";
import type { PushSubscription } from "@/convex/types";
import { getCurrentUser, getCurrentUserOrThrow } from "@/convex/users";
import { v, Validator } from "convex/values";

/** Max subscriptions kept per user; subscribing a new endpoint beyond
 * the cap drops the oldest entry (dedup happens first, so re-subscribing
 * an existing endpoint never evicts an unrelated one). */
export const MAX_PUSH_SUBSCRIPTIONS = 10;

/** Pure parameter validation for subscription args, before any DB read.
 * The server POSTs to `endpoint`, so it must be a credential-free
 * `https:` URL (not an arbitrary scheme or userinfo), the keys must be
 * base64url of the real lengths (16-byte auth secrets encode to 22
 * chars, 65-byte p256dh keys to 87), and `expirationTime` must be
 * `null` or a finite number. No push-service host allowlist: clients
 * register FCM/APNs/WNS/Mozilla endpoints, and a wrong list would break
 * legitimate subscriptions. */
function assertSubscriptionShape(
  subscription: unknown,
): asserts subscription is PushSubscription {
  const isBase64url = (value: unknown, expectedLength: number) =>
    typeof value === "string" &&
    value.length === expectedLength &&
    // Canonical unpadded base64url: padding `=` is not accepted.
    /^[A-Za-z0-9_-]+$/.test(value);
  const keys =
    typeof subscription === "object" && subscription !== null
      ? (subscription as { keys?: unknown }).keys
      : undefined;
  let endpointOk = false;
  if (
    typeof (subscription as { endpoint?: unknown } | null)?.endpoint ===
    "string"
  ) {
    try {
      const url = new URL((subscription as { endpoint: string }).endpoint);
      endpointOk =
        url.protocol === "https:" && url.username === "" && url.password === "";
    } catch {
      endpointOk = false;
    }
  }
  const expirationTime =
    typeof subscription === "object" && subscription !== null
      ? (subscription as { expirationTime?: unknown }).expirationTime
      : undefined;
  if (
    typeof subscription !== "object" ||
    subscription === null ||
    !endpointOk ||
    (expirationTime !== undefined &&
      expirationTime !== null &&
      (typeof expirationTime !== "number" ||
        !Number.isFinite(expirationTime))) ||
    typeof keys !== "object" ||
    keys === null ||
    !isBase64url((keys as { auth?: unknown }).auth, 22) ||
    !isBase64url((keys as { p256dh?: unknown }).p256dh, 87)
  ) {
    throw new Error("subscription must have an endpoint and auth/p256dh keys");
  }
}

/** Subscription identity is endpoint + keys. expirationTime is
 * optional null|number and can arrive as undefined vs stored null,
 * so matching on it would silently fail to remove. Endpoint and
 * keys are optional-chained: `removeInvalidSubscription` runs over
 * stored entries that predate `assertSubscriptionShape`, and a
 * missing (or null/undefined) entry or argument must not throw
 * (subscribe/unsubscribe still assert their argument first). */
function isSameSubscription(a: PushSubscription, b: PushSubscription): boolean {
  return (
    a?.endpoint === b?.endpoint &&
    a?.keys?.auth === b?.keys?.auth &&
    a?.keys?.p256dh === b?.keys?.p256dh
  );
}

/** The caller's own stored subscriptions only (endpoints + keys as
 * recorded by `subscribe`). Returns `[]` when signed out or before the
 * user row syncs, so a cold-start `useQuery` does not crash the
 * Settings switch. The client reconciles its browser subscription
 * against these endpoints: a browser subscription absent here was
 * dropped server-side and must not show as enabled. */
export const mySubscriptions = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    return user.pushSubscriptions ?? [];
  },
});

export const subscribe = mutation({
  args: {
    subscription: PushSubscriptionValidator,
  },
  handler: async (ctx, { subscription }) => {
    assertSubscriptionShape(subscription);
    const u = await getCurrentUserOrThrow(ctx);
    const user = await ctx.table("users").getX(u._id);
    user.pushSubscriptions = user.pushSubscriptions.filter(
      (s) => !isSameSubscription(s, subscription),
    );
    user.pushSubscriptions.push(subscription);
    while (user.pushSubscriptions.length > MAX_PUSH_SUBSCRIPTIONS) {
      user.pushSubscriptions.shift();
    }
    await user.patch(user);
  },
});

export const unsubscribe = mutation({
  args: {
    subscription: PushSubscriptionValidator,
  },
  handler: async (ctx, { subscription }) => {
    assertSubscriptionShape(subscription);
    const u = await getCurrentUserOrThrow(ctx);
    const user = await ctx.table("users").getX(u._id);
    user.pushSubscriptions = user.pushSubscriptions.filter(
      (s) => !isSameSubscription(s, subscription),
    );
    await user.patch(user);
  },
});

export const removeInvalidSubscription = internalMutation({
  args: {
    // Deliberately `v.any()`: cleanup must tolerate malformed legacy
    // entries/arguments that the strict validator would reject before
    // the handler can remove them; `isSameSubscription` optional-chains.
    subscription: v.any() as Validator<PushSubscription>,
    userId: v.id("users"),
  },
  handler: async (ctx, { subscription, userId }) => {
    const user = await ctx.table("users").getX(userId);
    user.pushSubscriptions = user.pushSubscriptions.filter(
      (s) => !isSameSubscription(s, subscription),
    );
    await user.patch(user);
  },
});
