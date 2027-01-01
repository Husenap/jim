import { Doc } from "@/convex/_generated/dataModel";
import { internalMutation, mutation, query } from "@/convex/functions";
import { removeOrReturn } from "@/convex/immutableExercises";
import { sendNotification } from "@/convex/notifications";
import { Ent, MutationCtx, QueryCtx } from "@/convex/types";
import { assertValidBodyweight } from "@/convex/validation";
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
    const user = await getCurrentUserOrThrow(ctx);

    if (user._id === userId) {
      throw new Error("You can't follow yourself!");
    }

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
// The drawer list is display-bounded; `total` (from edge IDs only, no
// user-doc hydration) keeps the header counts exact above the cap.
const MAX_FOLLOWER_LIST = 50;

export const followers = query({
  args: { userId: v.optional(v.id("users")) },
  handler: async (ctx, { userId }) => {
    if (!userId) return { list: [], total: 0 };
    const user = await ctx.table("users").getX(userId);
    const [list, ids] = await Promise.all([
      user.edge("followers").take(MAX_FOLLOWER_LIST).docs(),
      user.edge("followers").ids(),
    ]);
    return { list, total: ids.length };
  },
});
export const followees = query({
  args: { userId: v.optional(v.id("users")) },
  handler: async (ctx, { userId }) => {
    if (!userId) return { list: [], total: 0 };
    const user = await ctx.table("users").getX(userId);
    const [list, ids] = await Promise.all([
      user.edge("followees").take(MAX_FOLLOWER_LIST).docs(),
      user.edge("followees").ids(),
    ]);
    return { list, total: ids.length };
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
      // Same cap as the non-empty search branches below, so an empty
      // query cannot return an unbounded followee list.
      return user.edge("followees").take(15).docs();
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
    // Validate the pure parameter before any DB read (including the
    // auth lookup).
    assertValidBodyweight(bodyweight);
    // The link is rendered as `https://${link}`, so a stored value must
    // be a bare host: reject schemes, userinfo, paths, backslashes, and
    // whitespace (e.g. `victim.com@evil.com` or `//evil.com` would
    // otherwise misdirect the link).
    if (
      link !== undefined &&
      (link === "" || /[\s/@\\]/.test(link) || link.includes("://"))
    ) {
      throw new Error(
        "link must be a bare host like example.com, without a scheme, path, or @",
      );
    }
    const user = await getCurrentUser(ctx);
    if (user) {
      await ctx.table("users").getX(user._id).patch({ bio, link, bodyweight });
    }
  },
});

// Bodyweight-only counterpart of updateProfile, for surfaces (the
// Measurements navbar) that have no bio/link in hand: patching only
// bodyweight leaves bio/link untouched, whereas updateProfile with
// undefined bio/link would clear them. Same validation as above.
export const updateBodyweight = mutation({
  args: {
    bodyweight: v.optional(v.number()),
  },
  handler: async (ctx, { bodyweight }) => {
    assertValidBodyweight(bodyweight);
    // Intentionally non-throwing for a missing user row: the
    // bodyweight-only counterpart of `updateProfile`, for surfaces
    // (Measures navbar, live workout) with no bio/link in hand. Both
    // callers sit behind `auth.protect()`, but the user row may not
    // have synced yet on a cold start — silently no-op instead of
    // failing a best-effort set (pinned by users.test.ts). Real
    // lookup errors from `getCurrentUser` still propagate.
    const user = await getCurrentUser(ctx);
    if (user) {
      await ctx.table("users").getX(user._id).patch({ bodyweight });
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
async function webhookEventSeen(
  ctx: MutationCtx,
  eventId: string,
): Promise<boolean> {
  return (
    (await ctx
      .table("webhookEvents", "eventId", (q) => q.eq("eventId", eventId))
      .first()) !== null
  );
}

async function recordWebhookEventIfNew(
  ctx: MutationCtx,
  eventId: string | undefined,
  type: string,
): Promise<boolean> {
  if (!eventId) return true;
  if (await webhookEventSeen(ctx, eventId)) return false;
  await insertWebhookMarker(ctx, eventId, type);
  return true;
}

async function insertWebhookMarker(
  ctx: MutationCtx,
  eventId: string,
  type: string,
): Promise<void> {
  await ctx.table("webhookEvents").insert({ eventId, type });
}

/**
 * "Already deleted" marker keyed by Clerk id, stored in the same
 * `webhookEvents` table as delivery markers. A merge yields both a
 * `user.merged` and a `user.deleted` delivery for the removed account
 * (distinct svix-ids, no order guarantee), so keying idempotency on
 * the delivery `eventId` alone would make the second delivery throw
 * forever. The tombstone distinguishes "already purged" from "never
 * synced" — the latter must still throw so Clerk retries. Cleared
 * when the id is upserted again.
 */
const deletedTombstoneKey = (clerkUserId: string) =>
  `__deleted__:${clerkUserId}`;

async function clearDeletedTombstone(
  ctx: MutationCtx,
  clerkUserId: string,
): Promise<void> {
  const tombstones = await ctx
    .table("webhookEvents", "eventId", (q) =>
      q.eq("eventId", deletedTombstoneKey(clerkUserId)),
    )
    .docs();
  for (const tombstone of tombstones) {
    await ctx.table("webhookEvents").getX(tombstone._id).delete();
  }
}

/** Markers only matter while Clerk may still retry a delivery. */
const WEBHOOK_EVENT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/** Drop idempotency markers older than the retention window. */
export const pruneWebhookEvents = internalMutation({
  args: { cutoff: v.optional(v.number()) },
  handler: async (ctx, { cutoff }) => {
    const before = cutoff ?? Date.now() - WEBHOOK_EVENT_RETENTION_MS;
    // Oldest-first scan bounded by the 500-row batch: a `.filter` on
    // `_creationTime` would read every marker on each daily run. Rows
    // are visited in `_creationTime` order, so the first fresh row ends
    // the scan; leftover rows are picked up by the next daily run.
    const oldest = await ctx.table("webhookEvents").order("asc").take(500);
    for (const marker of oldest) {
      if (marker._creationTime >= before) break;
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

    // A live row for this id means the delete is over: drop any
    // already-deleted tombstone so a later delete is not suppressed.
    // Unconditional (not insert-only) so the invariant holds whichever
    // branch applies.
    await clearDeletedTombstone(ctx, data.id);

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
  args: {
    clerkUserId: v.string(),
    eventId: v.optional(v.string()),
    eventType: v.optional(v.string()),
  },
  async handler(ctx, { clerkUserId, eventId, eventType }) {
    // Already-applied deliveries are no-ops even when the user row is
    // already gone: a repeat of an applied delete must not throw and
    // keep Clerk retrying forever.
    if (eventId && (await webhookEventSeen(ctx, eventId))) return;
    if (await webhookEventSeen(ctx, deletedTombstoneKey(clerkUserId))) return;
    const user = await userByExternalIdMaybe(ctx, clerkUserId);
    if (!user) {
      // Throw (not a silent 200) so the webhook returns 500 and Clerk
      // retries until the user row lands — a 200 ends delivery and a
      // late `user.created` would resurrect a zombie profile. The
      // eventId is not consumed, so the retry still applies.
      throw new Error(
        `Can't delete user, there is none for Clerk user ID: ${clerkUserId}`,
      );
    }
    // Record the delivery and the "already deleted" tombstone in the
    // same transaction as the purge below, so a failed purge rolls
    // both back and a retry still applies.
    if (eventId) {
      await insertWebhookMarker(ctx, eventId, eventType ?? "user.deleted");
    }
    await insertWebhookMarker(
      ctx,
      deletedTombstoneKey(clerkUserId),
      "user.deleted.tombstone",
    );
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

export async function getCurrentUserOrThrow(ctx: QueryCtx | MutationCtx) {
  const userRecord = await getCurrentUser(ctx);
  if (!userRecord) throw new Error("Can't get current user");
  return await userRecord;
}

// `null` only for the expected "no current user" cases — no identity, or
// no `users` row for the identity's subject. Real lookup errors
// propagate instead of being masked as "not signed in".
export async function getCurrentUser(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    return null;
  }
  return await userByExternalIdMaybe(ctx, identity.subject);
}

// Overloaded so each ctx kind keeps its own `table` typing — a bare
// `QueryCtx | MutationCtx` union makes the Ents `.get` overloads
// uncallable. Both overloads derive their return type from
// `lookupByExternalId`, i.e. the `QueryCtx` ent type: for a
// `MutationCtx` the runtime object is actually an `EntWriter` (a
// superset for the read surface callers use — `._id`, `.doc()`,
// `.edge*`), so the declared type is an approximation, not the exact
// writer type. One read-only cast lookup suffices because `get` is
// identical on both ctx kinds; `entsTableFactory` already picked the
// writer impl from the original `ctx.db` before `functions.ts` blanked
// `db` on the custom ctx.
async function userByExternalIdMaybe(
  ctx: QueryCtx,
  externalId: string,
): Promise<Awaited<ReturnType<typeof lookupByExternalId>>>;
async function userByExternalIdMaybe(
  ctx: MutationCtx,
  externalId: string,
): Promise<Awaited<ReturnType<typeof lookupByExternalId>>>;
async function userByExternalIdMaybe(
  ctx: QueryCtx | MutationCtx,
  externalId: string,
) {
  return lookupByExternalId(ctx as QueryCtx, externalId);
}

async function lookupByExternalId(ctx: QueryCtx, externalId: string) {
  return await ctx.table("users").get("externalId", externalId);
}

export async function userByUsername(ctx: QueryCtx, username: string) {
  try {
    return await ctx.table("users").getX("username", username);
  } catch {
    return null;
  }
}
