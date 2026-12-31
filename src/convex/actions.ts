"use node";

import { internal } from "@/convex/_generated/api";
import { PushSubscriptionWithUserValidator } from "@/convex/schema";
import { internalAction } from "@/convex/_generated/server";
import { v } from "convex/values";
import webpush, { WebPushError } from "web-push";

export const sendNotification = internalAction({
  args: {
    subscriptions: v.array(PushSubscriptionWithUserValidator),
    payload: v.string(),
  },
  handler: async (ctx, { subscriptions, payload }) => {
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    if (!privateKey || !publicKey) {
      console.error("VAPID keys not configured; skipping notifications");
      throw new Error("VAPID keys not configured");
    }

    for (const subscription of subscriptions) {
      try {
        await webpush.sendNotification(subscription, payload, {
          vapidDetails: {
            subject: "mailto:jim@husseintaher.eu",
            privateKey,
            publicKey,
          },
        });
      } catch (e) {
        if (
          e instanceof WebPushError &&
          (e.statusCode === 410 || e.statusCode === 404)
        ) {
          // Gone / not found: the subscription is dead. Await the cleanup
          // so it is not lost, and guard it so one dead user cannot abort
          // delivery to the remaining subscriptions.
          try {
            await ctx.runMutation(
              internal.pushNotifications.removeInvalidSubscription,
              {
                subscription,
                userId: subscription.userId,
              },
            );
          } catch (cleanupError) {
            console.error(
              "Failed to remove invalid push subscription",
              cleanupError,
            );
          }
        } else {
          console.error("Push notification delivery failed", e);
        }
      }
    }
  },
});
