import { internalMutation, mutation } from "@/convex/functions";
import { PushSubscription } from "@/convex/types";
import { getCurrentUserOrThrow } from "@/convex/users";
import { v, Validator } from "convex/values";

/** Pure parameter validation for the `v.any()` subscription args, before
 * any DB read. The server POSTs to `endpoint`, so it must be a
 * credential-free `https:` URL (not an arbitrary scheme or userinfo),
 * the keys must be base64url of the real lengths (16-byte auth secrets
 * encode to 22 chars, 65-byte p256dh keys to 87), and `expirationTime`
 * must be `null` or a finite number. No push-service host allowlist:
 * clients register FCM/APNs/WNS/Mozilla endpoints, and a wrong list
 * would break legitimate subscriptions. */
function assertSubscriptionShape(
  subscription: unknown,
): asserts subscription is PushSubscription {
  const isBase64url = (value: unknown, expectedLength: number) =>
    typeof value === "string" &&
    value.length === expectedLength &&
    /^[A-Za-z0-9_-]+={0,2}$/.test(value);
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

export const subscribe = mutation({
  args: {
    subscription: v.any() as Validator<PushSubscription>,
  },
  handler: async (ctx, { subscription }) => {
    assertSubscriptionShape(subscription);
    const u = await getCurrentUserOrThrow(ctx);
    const user = await ctx.table("users").getX(u._id);
    user.pushSubscriptions = user.pushSubscriptions.filter(
      (s) => !isSameSubscription(s, subscription),
    );
    user.pushSubscriptions.push(subscription);
    await user.patch(user);
  },
});

export const unsubscribe = mutation({
  args: {
    subscription: v.any() as Validator<PushSubscription>,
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
