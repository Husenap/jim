import { Doc } from "@/convex/_generated/dataModel";
import { internalMutation, mutation, query } from "@/convex/functions";
import { removeOrReturn } from "@/convex/immutableExercises";
import { sendNotification } from "@/convex/notifications";
import { Ent, MutationCtx, QueryCtx } from "@/convex/types";
import { v } from "convex/values";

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
    // Null-tolerant: on cold start the Clerk token can still be loading
    // when this first runs, and a throw here crashes the page via
    // useQuery. Return [] and let the subscription re-run once the
    // identity is available.
    const user = await getCurrentUser(ctx);
    if (!user) return [];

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

const clerkUserDataValidator = v.object({
  id: v.string(),
  username: v.optional(v.union(v.string(), v.null())),
  first_name: v.optional(v.union(v.string(), v.null())),
  last_name: v.optional(v.union(v.string(), v.null())),
  image_url: v.optional(v.union(v.string(), v.null())),
});

/**
 * Idempotency for webhook retries: returns false (no-op) when `eventId`
 * was already applied. The marker is inserted in the caller's
 * transaction, so a throw while applying rolls it back and a retry
 * still takes effect.
 */
async function recordWebhookEventIfNew(
  ctx: MutationCtx,
  eventId: string | undefined,
  type: string,
): Promise<boolean> {
  if (!eventId) return true;
  const seen = await ctx
    .table("webhookEvents", "eventId", (q) => q.eq("eventId", eventId))
    .first();
  if (seen) return false;
  await ctx.table("webhookEvents").insert({ eventId, type });
  return true;
}

/** Markers only matter while Clerk may still retry a delivery. */
const WEBHOOK_EVENT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/** Drop idempotency markers older than the retention window. */
export const pruneWebhookEvents = internalMutation({
  args: { cutoff: v.optional(v.number()) },
  handler: async (ctx, { cutoff }) => {
    const before = cutoff ?? Date.now() - WEBHOOK_EVENT_RETENTION_MS;
    // One batch per run: a large backlog cannot blow the mutation's
    // read/write budget, and leftover rows are picked up by the next
    // daily run.
    const stale = await ctx
      .table("webhookEvents")
      .filter((q) => q.lt(q.field("_creationTime"), before))
      .take(500);
    for (const marker of stale) {
      await ctx.table("webhookEvents").getX(marker._id).delete();
    }
  },
});

export const upsertFromClerk = internalMutation({
  args: {
    data: clerkUserDataValidator,
    eventId: v.optional(v.string()),
  },
  async handler(ctx, { data, eventId }) {
    if (!(await recordWebhookEventIfNew(ctx, eventId, "user.upsert"))) return;

    const existing = await userByExternalIdMaybe(ctx, data.id);
    if (existing) {
      // Preserve pushSubscriptions: only the first insert initialises it.
      // Patch only fields Clerk actually sent: a null username/name must
      // not erase a previously set value.
      const patch: Partial<
        Pick<Doc<"users">, "username" | "imageURL" | "name">
      > = {};
      if (typeof data.username === "string") patch.username = data.username;
      if (typeof data.image_url === "string") patch.imageURL = data.image_url;
      if (data.first_name || data.last_name) {
        patch.name = [data.first_name ?? "", data.last_name ?? ""]
          .join(" ")
          .trim();
      }
      if (Object.keys(patch).length > 0) {
        await ctx.table("users").getX(existing._id).patch(patch);
      }
    } else {
      await ctx.table("users").insert({
        username: data.username ?? "",
        imageURL: data.image_url ?? undefined,
        name:
          data.first_name || data.last_name
            ? [data.first_name ?? "", data.last_name ?? ""].join(" ").trim()
            : (data.username ?? ""),
        externalId: data.id,
        pushSubscriptions: [],
      });
    }
  },
});

export const deleteFromClerk = internalMutation({
  args: { clerkUserId: v.string(), eventId: v.optional(v.string()) },
  async handler(ctx, { clerkUserId, eventId }) {
    // Existence first: an unknown id must not consume the eventId, or a
    // replayed delivery after the user row lands would be a no-op.
    const user = await userByExternalIdMaybe(ctx, clerkUserId);
    if (!user) {
      console.warn(
        `Can't delete user, there is none for Clerk user ID: ${clerkUserId}`,
      );
      return;
    }
    if (!(await recordWebhookEventIfNew(ctx, eventId, "user.deleted"))) return;
    // Cascade instead of leaving orphaned workouts/comments behind.
    await purgeUserData(ctx, user);
    await clearFollowEdges(ctx, user);
    await ctx.table("users").getX(user._id).delete();
  },
});

/** Delete every row owned by `user`, decrementing immutable-exercise refcounts. */
async function purgeUserData(
  ctx: MutationCtx,
  user: Ent<"users">,
): Promise<void> {
  // Active workout first, decrementing immutable-exercise refcounts.
  // Singular edge: resolves to null when there is no active workout
  // (the common case), and errors from the cascade itself propagate
  // instead of being swallowed by a catch-all.
  const activeWorkout = await user.edge("activeWorkout");
  if (activeWorkout) {
    // Sequential: removeOrReturn reads then patches refCount, so
    // concurrent calls for a duplicated exercise would both patch
    // the same N-1 and leak one count.
    for (const e of activeWorkout.exercises) {
      await removeOrReturn(ctx, e.exercise);
    }
    await ctx.table("activeWorkouts").getX(activeWorkout._id).delete();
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
    // Sequential, for the same refcount reason as above.
    for (const e of workout.exercises) {
      await removeOrReturn(ctx, e.exercise);
    }
    await workout.delete();
  }

  // Comments the user authored on other people's workouts.
  for (const comment of await user.edge("comments").docs()) {
    await ctx.table("comments").getX(comment._id).delete();
  }

  // Likes the user left on other people's workouts (stored on the
  // workout side as `likers`), so a reset/purge leaves no dangling
  // liker ids behind.
  for (const liked of await user.edge("likedWorkouts").docs()) {
    await ctx
      .table("workouts")
      .getX(liked._id)
      .patch({ likers: { remove: [user._id] } });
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

/** Remove both directions of `user`'s follow edges. */
async function clearFollowEdges(
  ctx: MutationCtx,
  user: Ent<"users">,
): Promise<void> {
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
}

/**
 * Safety allowlist for the E2E-only mutations below: they accept an
 * arbitrary `username` and destroy data, so only usernames in the
 * throwaway per-machine scheme (`e2e-owner-*` / `e2e-spectator-*`,
 * see `e2e/helpers/env.ts`) may be targeted. Email overrides must
 * keep one of these prefixes for the same reason.
 */
const TEST_USERNAME = /^e2e-(owner|spectator)-/;

/**
 * E2E-only: fully purge a throwaway test user's data, then the user
 * record itself. Unlike `deleteFromClerk`, this decrements
 * `immutableExercises` refcounts as it goes (a bare user-doc delete
 * cascades the edge rows but leaves refcounts inflated). Invoke via
 * `convex run internal.users.purgeTestUserData` from the Playwright
 * sweep (internal functions are not callable from the HTTP API).
 * No-op (returns false) for non-E2E usernames and unknown users.
 */
export const purgeTestUserData = internalMutation({
  args: { username: v.string() },
  async handler(ctx, { username }) {
    if (!TEST_USERNAME.test(username)) return false;
    const user = await userByUsername(ctx, username);
    if (!user) return false;
    await purgeUserData(ctx, user);
    // Clear follow edges first so other users are not left with
    // dangling `followees` entries pointing at the deleted doc.
    await clearFollowEdges(ctx, user);
    await ctx.table("users").getX(user._id).delete();
    return true;
  },
});

/**
 * E2E-only: wipe a test user's data (workouts, routines, custom
 * exercises, sick leaves, comments, follow edges) but keep the user
 * record itself, so a fresh `signInAs` starts from a clean slate
 * without waiting for a Clerk webhook to recreate the user. No-op
 * (returns false) for non-E2E usernames and unknown users. Invoke
 * via `convex run` from
 * `e2e/helpers/auth.ts`.
 */
export const resetTestUserData = internalMutation({
  args: { username: v.string() },
  async handler(ctx, { username }) {
    if (!TEST_USERNAME.test(username)) return false;
    const user = await userByUsername(ctx, username);
    if (!user) return false;
    await purgeUserData(ctx, user);
    await clearFollowEdges(ctx, user);
    // Profile fields live on the user record itself, so purgeUserData
    // leaves them behind; clear them too or the next signInAs inherits
    // the previous test's bio/link/bodyweight (and a fill of the same
    // value is a no-op that leaves Save disabled).
    await ctx
      .table("users")
      .getX(user._id)
      .patch({ bio: undefined, link: undefined, bodyweight: undefined });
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

async function userByExternalIdMaybe(ctx: QueryCtx, externalId: string) {
  return await ctx.table("users").get("externalId", externalId);
}

export async function userByUsername(ctx: QueryCtx, username: string) {
  try {
    return await ctx.table("users").getX("username", username);
  } catch {
    return null;
  }
}
