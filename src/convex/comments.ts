import { mutation } from "@/convex/functions";
import { sendNotification } from "@/convex/notifications";
import { getCurrentUserOrThrow } from "@/convex/users";
import { v } from "convex/values";

export const addComment = mutation({
  args: {
    text: v.string(),
    workoutId: v.id("workouts"),
  },
  handler: async (ctx, { text, workoutId }) => {
    // Pure parameter validation before any DB read (including auth).
    if (text.trim() === "") {
      throw new Error("Comment text must not be empty");
    }
    const user = await getCurrentUserOrThrow(ctx);
    const workout = await ctx.table("workouts").getX(workoutId);
    // Prior commenters, captured before the insert so the new comment
    // is not counted as prior participation.
    const priorCommenterIds = [
      ...new Set((await workout.edge("comments")).map((c) => c.authorId)),
    ];
    const trimmedText = text.trim();
    await ctx.table("comments").insert({
      text: trimmedText,
      workoutId,
      authorId: user._id,
    });
    // Resolve the owner with a non-throwing `get`, not `edge("user")`:
    // a dangling `userId` (e.g. after a manual data edit outside
    // `purgeUserData`) makes the singular edge throw, which would roll
    // back the comment above. The comment must still land, so skip
    // the owner notification instead when the owner row is missing.
    const owner = await ctx.table("users").get(workout.userId);
    if (owner !== null && workout.userId !== user._id) {
      await sendNotification(
        ctx,
        owner.pushSubscriptions.map((s) => ({ ...s, userId: owner._id })),
        {
          title: `${user.name} commented on your workout!`,
          body: trimmedText,
          icon: user.imageURL,
          path: `/post/${workout._id}`,
        },
      );
    }
    // Everyone else who has commented on this workout before also
    // hears about the new comment (never the author, never the owner,
    // who got the owner-specific notification above).
    const priorCommenters = (
      await Promise.all(
        priorCommenterIds
          .filter((id) => id !== user._id && id !== workout.userId)
          .map((id) => ctx.table("users").get(id)),
      )
    ).filter((u) => u !== null);
    if (priorCommenters.length > 0) {
      await sendNotification(
        ctx,
        priorCommenters.flatMap((commenter) =>
          commenter.pushSubscriptions.map((s) => ({
            ...s,
            userId: commenter._id,
          })),
        ),
        {
          title: owner
            ? `${user.name} also commented on ${owner.name}'s workout`
            : `${user.name} also commented on a workout`,
          body: trimmedText,
          icon: user.imageURL,
          path: `/post/${workout._id}`,
        },
      );
    }
  },
});
