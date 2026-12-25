import { internalMutation, mutation, query } from "@/convex/functions";
import { removeOrReturn } from "@/convex/immutableExercises";
import { sendNotification } from "@/convex/notifications";
import { Ent, MutationCtx, QueryCtx } from "@/convex/types";
import { UserJSON } from "@clerk/backend";
import { v, Validator } from "convex/values";

export const current = query({
  args: {},
  handler: async (ctx) => {
    return (await getCurrentUser(ctx))?.doc();
  },
});

export const byUsername = query({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    return (await userByUsername(ctx, username))?.doc();
  },
});

export const toggleFollow = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const user = await getCurrentUser(ctx);

    if (!user) return;

    if (await user.edge("followees").has(userId)) {
      await ctx
        .table("users")
        .getX(user._id)
        .patch({
          followees: { remove: [userId] },
        });
    } else {
      await ctx
        .table("users")
        .getX(user._id)
        .patch({
          followees: { add: [userId] },
        });
      const followee = await ctx.table("users").getX(userId);
      await sendNotification(
        ctx,
        followee.pushSubscriptions.map((s) => ({ ...s, userId: followee._id })),
        {
          title: "Jim",
          body: `${user.name} started following you!`,
          icon: user.imageURL,
          path: `/user/${user.username}`,
        },
      );
    }
  },
});

export const isFollower = query({
  args: { userId: v.optional(v.id("users")) },
  handler: async (ctx, { userId }) => {
    if (!userId) return false;
    const user = await getCurrentUser(ctx);
    if (!user) return false;
    return await user.edge("followers").has(userId);
  },
});
export const isFollowee = query({
  args: { userId: v.optional(v.id("users")) },
  handler: async (ctx, { userId }) => {
    if (!userId) return false;
    const user = await getCurrentUser(ctx);
    if (!user) return false;
    return await user.edge("followees").has(userId);
  },
});
export const followers = query({
  args: { userId: v.optional(v.id("users")) },
  handler: async (ctx, { userId }) => {
    if (!userId) return [];
    return await ctx.table("users").getX(userId).edge("followers").docs();
  },
});
export const followees = query({
  args: { userId: v.optional(v.id("users")) },
  handler: async (ctx, { userId }) => {
    if (!userId) return [];
    return await ctx.table("users").getX(userId).edge("followees").docs();
  },
});

export const search = query({
  args: { search: v.string() },
  handler: async (ctx, { search }) => {
    const user = await getCurrentUserOrThrow(ctx);

    if (search === "") {
      return user.edge("followees").docs();
    }

    const map = new Map();
    const groups = await Promise.all([
      ctx
        .table("users")
        .search("search_name", (q) => q.search("name", search))
        .filter((q) => q.neq(q.field("_id"), user._id))
        .take(15)
        .docs(),
      ctx
        .table("users")
        .search("search_username", (q) => q.search("username", search))
        .filter((q) => q.neq(q.field("_id"), user._id))
        .take(15)
        .docs(),
    ]);
    for (const group of groups) {
      for (const user of group) {
        map.set(user._id, user);
      }
    }
    return [...map.values()];
  },
});

export const updateProfile = mutation({
  args: {
    bio: v.optional(v.string()),
    link: v.optional(v.string()),
    bodyweight: v.optional(v.number()),
  },
  handler: async (ctx, { bio, link, bodyweight }) => {
    const user = await getCurrentUser(ctx);
    if (user) {
      await ctx.table("users").getX(user._id).patch({ bio, link, bodyweight });
    }
  },
});

export const upsertFromClerk = internalMutation({
  args: { data: v.any() as Validator<UserJSON> }, // no runtime validation, trust Clerk
  async handler(ctx, { data }) {
    const userAttributes = {
      username: data.username as string,
      imageURL: data.image_url,
      name:
        data.first_name || data.last_name
          ? [data.first_name ?? "", data.last_name ?? ""].join(" ").trim()
          : data.username!,
      externalId: data.id,
      pushSubscriptions: [],
    };

    try {
      const user = await userByExternalId(ctx, data.id);
      await ctx.table("users").getX(user._id).patch(userAttributes);
    } catch {
      await ctx.table("users").insert(userAttributes);
    }
  },
});

export const deleteFromClerk = internalMutation({
  args: { clerkUserId: v.string() },
  async handler(ctx, { clerkUserId }) {
    const user = await userByExternalId(ctx, clerkUserId);

    if (user !== null) {
      await ctx.table("users").getX(user._id).delete();
    } else {
      console.warn(
        `Can't delete user, there is none for Clerk user ID: ${clerkUserId}`,
      );
    }
  },
});

/**
 * E2E-only: fully purge a throwaway test user's data, then the user
 * record itself. `deleteFromClerk` only deletes the `users` doc, which
 * orphans workouts/routines/activeWorkouts and breaks queries that
 * `getX` the user. Invoke via `convex run internal.users.purgeTestUserData`
 * from the Playwright setup/teardown (internal functions are not
 * callable from the HTTP API). No-op when the user does not exist.
 */
/** Delete every row owned by `user`, decrementing immutable-exercise refcounts. */
async function purgeUserData(
  ctx: MutationCtx,
  user: Ent<"users">,
): Promise<void> {
  // Active workout first, decrementing immutable-exercise refcounts.
  try {
    const activeWorkout = await user.edgeX("activeWorkout");
    await Promise.all(
      activeWorkout.exercises.map(async (e) => removeOrReturn(ctx, e.exercise)),
    );
    await ctx.table("activeWorkouts").getX(activeWorkout._id).delete();
  } catch {
    // No active workout.
  }

  // Finished workouts: remove their comments (any author), decrement
  // refcounts, then delete the workout. `.docs()` yields plain docs,
  // so re-fetch as Ents when edge access is needed.
  for (const workoutDoc of await ctx
    .table("workouts", "userId", (q) => q.eq("userId", user._id))
    .docs()) {
    const workout = await ctx.table("workouts").getX(workoutDoc._id);
    for (const comment of await workout.edge("comments").docs()) {
      await ctx.table("comments").getX(comment._id).delete();
    }
    await Promise.all(
      workout.exercises.map(async (e) => removeOrReturn(ctx, e.exercise)),
    );
    await workout.delete();
  }

  // Comments the user authored on other people's workouts.
  for (const comment of await user.edge("comments").docs()) {
    await ctx.table("comments").getX(comment._id).delete();
  }

  for (const routine of await user.edge("routines").docs()) {
    await ctx.table("routines").getX(routine._id).delete();
  }
  for (const exercise of await user.edge("exercises").docs()) {
    await ctx.table("exercises").getX(exercise._id).delete();
  }
  for (const sickLeave of await user.edge("sickLeaves").docs()) {
    await ctx.table("sickLeaves").getX(sickLeave._id).delete();
  }
  for (const past of await user.edge("pastExerciseSets").docs()) {
    await ctx.table("pastExerciseSets").getX(past._id).delete();
  }
}

export const purgeTestUserData = internalMutation({
  args: { username: v.string() },
  async handler(ctx, { username }) {
    const user = await userByUsername(ctx, username);
    if (!user) return false;
    await purgeUserData(ctx, user);
    await ctx.table("users").getX(user._id).delete();
    return true;
  },
});

/**
 * E2E-only: wipe a test user's data (workouts, routines, custom
 * exercises, sick leaves, comments, follow edges) but keep the user
 * record itself, so a fresh `signInAs` starts from a clean slate
 * without waiting for a Clerk webhook to recreate the user. No-op
 * when the user does not exist. Invoke via `convex run` from
 * `e2e/helpers/auth.ts`.
 */
export const resetTestUserData = internalMutation({
  args: { username: v.string() },
  async handler(ctx, { username }) {
    const user = await userByUsername(ctx, username);
    if (!user) return false;
    await purgeUserData(ctx, user);
    const followers = (await user.edge("followers").docs()).map((u) => u._id);
    const followees = (await user.edge("followees").docs()).map((u) => u._id);
    if (followers.length > 0) {
      await ctx
        .table("users")
        .getX(user._id)
        .patch({ followers: { remove: followers } });
    }
    if (followees.length > 0) {
      await ctx
        .table("users")
        .getX(user._id)
        .patch({ followees: { remove: followees } });
    }
    return true;
  },
});

export async function getCurrentUserOrThrow(ctx: QueryCtx) {
  const userRecord = await getCurrentUser(ctx);
  if (!userRecord) throw new Error("Can't get current user");
  return await userRecord;
}

export async function getCurrentUser(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    return null;
  }
  try {
    return await userByExternalId(ctx, identity.subject);
  } catch {
    return null;
  }
}

async function userByExternalId(ctx: QueryCtx, externalId: string) {
  return await ctx.table("users").getX("externalId", externalId);
}

export async function userByUsername(ctx: QueryCtx, username: string) {
  try {
    return await ctx.table("users").getX("username", username);
  } catch {
    return null;
  }
}
