import { internal } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import type { PushSubscription } from "@/convex/types";
import { MutationCtx } from "@/convex/types";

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
  if (subscriptions.length <= 0) return;

  // A scheduling failure must not roll back the originating mutation:
  // log and swallow instead of propagating the runAfter error.
  try {
    await ctx.scheduler.runAfter(
      delayMs ?? 0,
      internal.actions.sendNotification,
      {
        subscriptions,
        payload: JSON.stringify(payload),
      },
    );
  } catch (e) {
    console.error("Failed to schedule push notification", e);
  }
}
