import { internalMutation, mutation } from "@/convex/functions";
import { PushSubscription } from "@/convex/types";
import { getCurrentUserOrThrow } from "@/convex/users";
import { v, Validator } from "convex/values";

/** Pure parameter validation for the `v.any()` subscription args, before
 * any DB read. The server POSTs to `endpoint`, so it must be an
 * `https:` URL (not an arbitrary scheme or host), and the keys must
 * look like base64url of plausible length (real auth secrets are 16
 * bytes, p256dh keys 65 bytes) — not merely non-empty strings. */
function assertSubscriptionShape(
  subscription: unknown,
): asserts subscription is PushSubscription {
  const isBase64url = (value: unknown, minLength: number) =>
    typeof value === "string" &&
    value.length >= minLength &&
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
      endpointOk =
        new URL((subscription as { endpoint: string }).endpoint).protocol ===
        "https:";
    } catch {
      endpointOk = false;
    }
  }
  if (
    typeof subscription !== "object" ||
    subscription === null ||
    !endpointOk ||
    typeof keys !== "object" ||
    keys === null ||
    !isBase64url((keys as { auth?: unknown }).auth, 16) ||
    !isBase64url((keys as { p256dh?: unknown }).p256dh, 32)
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
