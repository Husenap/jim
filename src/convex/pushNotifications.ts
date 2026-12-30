import { internalMutation, mutation } from "@/convex/functions";
import { PushSubscription } from "@/convex/types";
import { getCurrentUserOrThrow } from "@/convex/users";
import { v, Validator } from "convex/values";

/** Pure parameter validation for the `v.any()` subscription args, before
 * any DB read. Requires non-empty strings: an empty endpoint/key would
 * pass a type check but fail later at send time. */
function assertSubscriptionShape(
  subscription: unknown,
): asserts subscription is PushSubscription {
  const keys =
    typeof subscription === "object" && subscription !== null
      ? (subscription as { keys?: unknown }).keys
      : undefined;
  if (
    typeof subscription !== "object" ||
    subscription === null ||
    typeof (subscription as { endpoint?: unknown }).endpoint !== "string" ||
    (subscription as { endpoint: string }).endpoint === "" ||
    typeof keys !== "object" ||
    keys === null ||
    typeof (keys as { auth?: unknown }).auth !== "string" ||
    (keys as { auth: string }).auth === "" ||
    typeof (keys as { p256dh?: unknown }).p256dh !== "string" ||
    (keys as { p256dh: string }).p256dh === ""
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
