import type { UserJSON } from "@clerk/backend";
import { expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import {
  asUser,
  collect,
  convexTest,
  getDoc,
  modules,
  seedExercise,
  seedRoutine,
  seedUser,
} from "./setup.testing";

// Workouts.create rejects startTimes before 2020-01-01 or in the
// future, so fixtures use a fixed past timestamp.
const BASE_TIME = Date.UTC(2024, 0, 1, 12);

test("users.current resolves the authenticated user by identity subject", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, {
    externalId: "clerk-alice",
    username: "alice",
    name: "Alice",
  });

  const current = await asUser(t, "clerk-alice").query(api.users.current, {});

  expect(current?._id).toBe(userId);
  expect(current?.username).toBe("alice");
  expect(current?.name).toBe("Alice");
});

test("users.current returns null when unauthenticated", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t);

  expect(await t.query(api.users.current, {})).toBeNull();
});

test("users.current returns null for an unknown identity subject", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });

  expect(
    await asUser(t, "clerk-unknown").query(api.users.current, {}),
  ).toBeNull();
});

test("users.externalId is unique: a duplicate insert is rejected", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-dup" });

  await expect(
    seedUser(t, { externalId: "clerk-dup", username: "dup2" }),
  ).rejects.toThrow(/duplicate document with field "externalId"/);
  expect(await collect(t, "users")).toHaveLength(1);
});

test("users.current throws on a legacy duplicate externalId (raw-db bypass)", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-legacy-dup", username: "first" });
  // A pre-uniqueness duplicate reachable only by bypassing the ents
  // writer check via ctx.db. The non-throwing .get must surface the
  // ambiguity as an error, not silently resolve to null or one row.
  await t.run(async (ctx) => {
    await ctx.db.insert("users", {
      name: "Second",
      username: "second",
      externalId: "clerk-legacy-dup",
      pushSubscriptions: [],
    });
  });

  await expect(
    asUser(t, "clerk-legacy-dup").query(api.users.current, {}),
  ).rejects.toThrow(/unique\(\) query returned more than one result/);
});

test("users.byUsername returns the user, or null for an unknown username", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { username: "alice", name: "Alice" });

  const found = await t.query(api.users.byUsername, { username: "alice" });
  expect(found?._id).toBe(userId);
  expect(
    await t.query(api.users.byUsername, { username: "nobody" }),
  ).toBeNull();
});

test("users.toggleFollow adds and then removes a followee", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, {
    externalId: "clerk-alice",
    username: "alice",
  });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.users.toggleFollow, { userId: bobId });
  expect(await alice.query(api.users.isFollowee, { userId: bobId })).toBe(true);
  expect(await alice.query(api.users.isFollower, { userId: bobId })).toBe(
    false,
  );
  const followers = await alice.query(api.users.followers, { userId: bobId });
  expect(followers.list.map((u) => u._id)).toEqual([aliceId]);
  expect(followers.total).toBe(1);

  await alice.mutation(api.users.toggleFollow, { userId: bobId });
  expect(await alice.query(api.users.isFollowee, { userId: bobId })).toBe(
    false,
  );
});

test("users.followers/followees cap the list at 50 but report the exact total", async () => {
  const t = convexTest(schema, modules);
  const targetId = await seedUser(t, {
    externalId: "clerk-target",
    username: "target",
    name: "Target",
  });
  const followerIds: string[] = [];
  for (let i = 0; i < 51; i++) {
    const externalId = `clerk-follower-${i}`;
    const followerId = await seedUser(t, {
      externalId,
      username: `follower${i}`,
      name: `Follower ${i}`,
    });
    followerIds.push(followerId as string);
    await asUser(t, externalId).mutation(api.users.toggleFollow, {
      userId: targetId,
    });
  }

  const followers = await t.query(api.users.followers, { userId: targetId });
  expect(followers.list).toHaveLength(50);
  expect(followers.total).toBe(51);
  expect(followers.list.map((u) => u._id)).toEqual(followerIds.slice(0, 50));

  const firstFollower = await t.query(api.users.followees, {
    userId: followerIds[0] as never,
  });
  expect(firstFollower.list.map((u) => u._id)).toEqual([targetId]);
  expect(firstFollower.total).toBe(1);

  // No userId: empty list and zero total, matching the previous `[]` shape.
  expect(await t.query(api.users.followers, {})).toEqual({
    list: [],
    total: 0,
  });
  expect(await t.query(api.users.followees, {})).toEqual({
    list: [],
    total: 0,
  });
});

test("users.toggleFollow throws when unauthenticated", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });

  await expect(
    t.mutation(api.users.toggleFollow, { userId: bobId }),
  ).rejects.toThrow("Can't get current user");
});

test("users.toggleFollow rejects following yourself", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, {
    externalId: "clerk-alice",
    username: "alice",
  });

  await expect(
    asUser(t, "clerk-alice").mutation(api.users.toggleFollow, {
      userId: aliceId,
    }),
  ).rejects.toThrow("You can't follow yourself!");
});

test("users.updateProfile patches the authenticated user and ignores guests", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });

  await asUser(t, "clerk-alice").mutation(api.users.updateProfile, {
    bio: "Lifts things",
    bodyweight: 80,
  });
  const updated = await getDoc(t, "users", userId);
  expect(updated?.bio).toBe("Lifts things");
  expect(updated?.bodyweight).toBe(80);

  await expect(
    t.mutation(api.users.updateProfile, { bio: "Guest" }),
  ).resolves.toBeNull();
  expect((await getDoc(t, "users", userId))?.bio).toBe("Lifts things");
});

test("users.updateProfile rejects zero, negative, and non-finite bodyweights", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  for (const bodyweight of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    await expect(
      alice.mutation(api.users.updateProfile, { bodyweight }),
    ).rejects.toThrow(/bodyweight/);
  }
  expect((await getDoc(t, "users", userId))?.bodyweight).toBeUndefined();

  // Clearing with undefined still works after a valid value.
  await alice.mutation(api.users.updateProfile, { bodyweight: 80 });
  expect((await getDoc(t, "users", userId))?.bodyweight).toBe(80);
  await alice.mutation(api.users.updateProfile, { bodyweight: undefined });
  expect((await getDoc(t, "users", userId))?.bodyweight).toBeUndefined();
});

test("users.updateProfile rejects links with scheme, @, path, or whitespace", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  for (const link of [
    "victim.com@evil.com",
    "//evil.com",
    "https://example.com",
    "example.com/path",
    "example.com\\evil",
    "exa mple.com",
    "",
  ]) {
    await expect(
      alice.mutation(api.users.updateProfile, { link }),
    ).rejects.toThrow(/link/);
  }
  expect((await getDoc(t, "users", userId))?.link).toBeUndefined();

  await alice.mutation(api.users.updateProfile, { link: "example.com" });
  expect((await getDoc(t, "users", userId))?.link).toBe("example.com");
});

test("users.updateBodyweight patches only bodyweight and validates it", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.users.updateProfile, {
    bio: "Lifts things",
    link: "example.com",
  });

  await alice.mutation(api.users.updateBodyweight, { bodyweight: 80 });
  const updated = await getDoc(t, "users", userId);
  expect(updated?.bodyweight).toBe(80);
  // bio/link are left untouched.
  expect(updated?.bio).toBe("Lifts things");
  expect(updated?.link).toBe("example.com");

  for (const bodyweight of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    await expect(
      alice.mutation(api.users.updateBodyweight, { bodyweight }),
    ).rejects.toThrow(/bodyweight/);
  }
  expect((await getDoc(t, "users", userId))?.bodyweight).toBe(80);

  // Clearing with undefined still works after a valid value.
  await alice.mutation(api.users.updateBodyweight, { bodyweight: undefined });
  expect((await getDoc(t, "users", userId))?.bodyweight).toBeUndefined();

  await expect(
    t.mutation(api.users.updateBodyweight, { bodyweight: 90 }),
  ).resolves.toBeNull();
  expect((await getDoc(t, "users", userId))?.bodyweight).toBeUndefined();

  // Authenticated but no `users` row yet (unsynced): also a silent
  // no-op, distinct from the unauthenticated case above.
  await expect(
    asUser(t, "clerk-ghost").mutation(api.users.updateBodyweight, {
      bodyweight: 90,
    }),
  ).resolves.toBeNull();
  expect((await getDoc(t, "users", userId))?.bodyweight).toBeUndefined();
});

// The handler only reads id/username/image_url/first_name/last_name, and
// the strict v.object validator rejects extra Clerk properties (http.ts
// picks the five fields before calling), but the generated types demand a
// full UserJSON — cast the partial payload.
function clerkData(data: Record<string, unknown>): UserJSON {
  return data as unknown as UserJSON;
}

test("users.upsertFromClerk inserts a new user from Clerk data", async () => {
  const t = convexTest(schema, modules);

  await t.mutation(internal.users.upsertFromClerk, {
    data: clerkData({
      id: "clerk-new",
      username: "carol",
      first_name: "Carol",
      last_name: "Smith",
      image_url: "https://example.com/carol.png",
    }),
  });

  const users = await collect(t, "users");
  expect(users).toHaveLength(1);
  expect(users[0]).toMatchObject({
    externalId: "clerk-new",
    username: "carol",
    name: "Carol Smith",
    imageURL: "https://example.com/carol.png",
    pushSubscriptions: [],
  });
});

test("users.upsertFromClerk patches an existing user and preserves pushSubscriptions", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, {
    externalId: "clerk-alice",
    username: "alice",
    name: "Alice",
  });
  await asUser(t, "clerk-alice").mutation(api.pushNotifications.subscribe, {
    subscription: {
      endpoint: "https://push.example/1",
      keys: {
        p256dh:
          "BBnYhD2X2mI4oP7qR8sT1uV3wX5yZ7aB9cD1eF3gH5iJ7kL9mN1oP3qR5sT7uV9wX1yZ3aB5cD7eF9gHABCDEFG",
        auth: "aBcDeFgHiJkLmNoPqRsTuV",
      },
    },
  });
  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toHaveLength(1);

  await t.mutation(internal.users.upsertFromClerk, {
    data: clerkData({
      id: "clerk-alice",
      username: "alice2",
      first_name: "Alicia",
      last_name: "Smith",
      image_url: "https://example.com/alicia.png",
    }),
  });

  const users = await collect(t, "users");
  expect(users).toHaveLength(1);
  expect(users[0]).toMatchObject({
    _id: userId,
    username: "alice2",
    name: "Alicia Smith",
  });
  expect(users[0]?.pushSubscriptions).toHaveLength(1);
  expect(users[0]?.pushSubscriptions[0]).toMatchObject({
    endpoint: "https://push.example/1",
  });
});

test("users.upsertFromClerk is idempotent for a repeated eventId", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, {
    externalId: "clerk-alice",
    username: "alice",
    name: "Alice",
  });

  const data = clerkData({
    id: "clerk-alice",
    username: "alice2",
    first_name: "Alicia",
    last_name: "Smith",
    image_url: "https://example.com/alicia.png",
  });
  await t.mutation(internal.users.upsertFromClerk, {
    data,
    eventId: "evt_1",
  });
  // The duplicate delivery must not re-apply (here: rename back via a
  // different payload under the same event id).
  await t.mutation(internal.users.upsertFromClerk, {
    data: clerkData({
      id: "clerk-alice",
      username: "renamed-again",
      first_name: "Changed",
      last_name: "Name",
      image_url: "https://example.com/changed.png",
    }),
    eventId: "evt_1",
  });

  const users = await collect(t, "users");
  expect(users).toHaveLength(1);
  expect(users[0]).toMatchObject({ username: "alice2", name: "Alicia Smith" });
  expect(await collect(t, "webhookEvents")).toHaveLength(1);
});

test("users.upsertFromClerk applies a new eventId", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice", username: "alice" });

  await t.mutation(internal.users.upsertFromClerk, {
    data: clerkData({
      id: "clerk-alice",
      username: "alice2",
      first_name: "Alicia",
      last_name: "",
      image_url: null,
    }),
    eventId: "evt_1",
  });
  await t.mutation(internal.users.upsertFromClerk, {
    data: clerkData({
      id: "clerk-alice",
      username: "alice3",
      first_name: "Alicia",
      last_name: "Smith",
      image_url: null,
    }),
    eventId: "evt_2",
  });

  const users = await collect(t, "users");
  expect(users[0]).toMatchObject({ username: "alice3", name: "Alicia Smith" });
  expect(await collect(t, "webhookEvents")).toHaveLength(2);
});

test("users.upsertFromClerk patch preserves username and name when Clerk sends nulls", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, {
    externalId: "clerk-alice",
    username: "alice",
    name: "Alice Smith",
  });

  await t.mutation(internal.users.upsertFromClerk, {
    data: clerkData({
      id: "clerk-alice",
      username: null,
      first_name: null,
      last_name: null,
      image_url: null,
    }),
  });

  const users = await collect(t, "users");
  expect(users[0]).toMatchObject({ username: "alice", name: "Alice Smith" });
});

test("users.upsertFromClerk rejects a payload with undeclared Clerk properties", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(internal.users.upsertFromClerk, {
      data: clerkData({
        id: "clerk-alice",
        username: "alice",
        object: "user",
        has_image: false,
        email_addresses: [],
      }),
    }),
  ).rejects.toThrow();
  expect(await collect(t, "users")).toHaveLength(0);
});

test("users.upsertFromClerk rejects a payload without a Clerk id", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(internal.users.upsertFromClerk, {
      data: clerkData({ username: "no-id" }),
    }),
  ).rejects.toThrow();
  expect(await collect(t, "users")).toHaveLength(0);
});

test("users.deleteFromClerk deletes the user for a known Clerk id", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });

  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-alice",
  });

  expect(await collect(t, "users")).toHaveLength(0);
});

test("users.deleteFromClerk throws for an unknown Clerk id", async () => {
  const t = convexTest(schema, modules);

  // Throwing surfaces as a 500 from the webhook, so Clerk retries until
  // the user row lands instead of the delete being lost on a 200.
  await expect(
    t.mutation(internal.users.deleteFromClerk, { clerkUserId: "nope" }),
  ).rejects.toThrow(/no user|none for Clerk user ID/i);
});

test("users.deleteFromClerk is idempotent for a repeated eventId", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });

  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-alice",
    eventId: "evt_del_1",
  });
  await expect(
    t.mutation(internal.users.deleteFromClerk, {
      clerkUserId: "clerk-alice",
      eventId: "evt_del_1",
    }),
  ).resolves.toBeNull();
  expect(await collect(t, "users")).toHaveLength(0);
});

test("users.deleteFromClerk for an unknown id does not consume the eventId", async () => {
  const t = convexTest(schema, modules);

  // A delete for a not-yet-synced user must not record the idempotency
  // marker: if the user row lands afterwards and the delivery is
  // replayed, the delete still applies.
  await expect(
    t.mutation(internal.users.deleteFromClerk, {
      clerkUserId: "clerk-late",
      eventId: "evt_del_late",
    }),
  ).rejects.toThrow();
  expect(await collect(t, "webhookEvents")).toHaveLength(0);

  await seedUser(t, { externalId: "clerk-late" });
  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-late",
    eventId: "evt_del_late",
  });

  expect(await collect(t, "users")).toHaveLength(0);
  // The delivery marker plus the already-deleted tombstone.
  expect(await collect(t, "webhookEvents")).toHaveLength(2);
});

test("users.deleteFromClerk is a no-op for a distinct eventId after a successful delete", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });

  // A merge yields both a user.merged and a user.deleted delivery for
  // the same account, each with its own svix-id: the second must not
  // throw once the first has purged the account.
  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-alice",
    eventId: "evt_del_first",
  });
  await expect(
    t.mutation(internal.users.deleteFromClerk, {
      clerkUserId: "clerk-alice",
      eventId: "evt_del_second",
    }),
  ).resolves.toBeNull();
  expect(await collect(t, "users")).toHaveLength(0);
});

test("users.deleteFromClerk applies again after an upsert re-creates the user", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });

  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-alice",
    eventId: "evt_del_1",
  });
  // The same external id comes back (e.g. a re-created account): the
  // "already deleted" marker must not suppress the next real delete.
  await t.mutation(internal.users.upsertFromClerk, {
    data: clerkData({ id: "clerk-alice", username: "alice-again" }),
    eventId: "evt_upsert_again",
  });
  expect(await collect(t, "users")).toHaveLength(1);

  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-alice",
    eventId: "evt_del_2",
  });
  expect(await collect(t, "users")).toHaveLength(0);
});

test("users.deleteFromClerk records the source eventType and a tombstone", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });

  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-alice",
    eventId: "evt_merged_1",
    eventType: "user.merged",
  });

  expect(
    (await collect(t, "webhookEvents")).map((marker) => marker.type).sort(),
  ).toEqual(["user.deleted.tombstone", "user.merged"]);
});

test("users.deleteFromClerk purges owned data and refcounts instead of orphaning rows", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const alice = asUser(t, "clerk-alice");
  const bob = asUser(t, "clerk-bob");

  // Alice finishes a workout (creates a pastExerciseSets row) and Bob
  // follows her; Bob also comments on Alice's finished workout.
  const activeWorkoutId = await alice.mutation(api.activeWorkouts.create, {});
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId: activeWorkoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: activeWorkoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });
  await alice.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Alice day",
    startTime: BASE_TIME,
    endTime: BASE_TIME + 1_000,
  });
  const finished = (await collect(t, "workouts"))[0]!;
  await bob.mutation(api.users.toggleFollow, { userId: aliceId });
  await bob.mutation(api.comments.addComment, {
    workoutId: finished._id,
    text: "Nice",
  });

  expect(await collect(t, "workouts")).toHaveLength(1);
  expect(await collect(t, "comments")).toHaveLength(1);
  expect(await collect(t, "pastExerciseSets")).toHaveLength(1);
  expect(await collect(t, "immutableExercises")).toHaveLength(1);

  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-alice",
  });

  expect(await collect(t, "users")).toHaveLength(1);
  expect(await collect(t, "workouts")).toHaveLength(0);
  expect(await collect(t, "comments")).toHaveLength(0);
  expect(await collect(t, "pastExerciseSets")).toHaveLength(0);
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
  // The follow edge between Bob and Alice is gone.
  expect(
    await asUser(t, "clerk-bob").query(api.users.isFollowee, {
      userId: aliceId,
    }),
  ).toBe(false);
});

test("users.deleteFromClerk purges an active workout and outgoing likes", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const alice = asUser(t, "clerk-alice");
  const bob = asUser(t, "clerk-bob");

  // Bob finishes a workout; Alice likes it (outgoing like) and still has
  // an active workout of her own when the delete arrives.
  const bobActiveId = await bob.mutation(api.activeWorkouts.create, {});
  await bob.mutation(api.activeWorkouts.addExercise, {
    workoutId: bobActiveId,
    exerciseId: bench,
  });
  await bob.mutation(api.activeWorkouts.updateSet, {
    id: bobActiveId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });
  await bob.mutation(api.workouts.create, {
    activeWorkoutId: bobActiveId,
    title: "Bob day",
    startTime: BASE_TIME,
    endTime: BASE_TIME + 1_000,
  });
  const bobWorkout = (await collect(t, "workouts"))[0]!;
  await alice.mutation(api.workouts.toggleLike, { workoutId: bobWorkout._id });

  const aliceActiveId = await alice.mutation(api.activeWorkouts.create, {});
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId: aliceActiveId,
    exerciseId: bench,
  });

  expect(await collect(t, "activeWorkouts")).toHaveLength(1);
  expect(
    (
      await t.query(api.workouts.details, { workoutId: bobWorkout._id })
    )?.workout.likers.map((liker) => liker._id),
  ).toEqual([aliceId]);

  await t.mutation(internal.users.deleteFromClerk, {
    clerkUserId: "clerk-alice",
  });

  // Alice's active workout is gone and the immutable exercise refcount
  // drops back to the one Bob's finished workout still holds.
  expect(await collect(t, "activeWorkouts")).toHaveLength(0);
  expect(await collect(t, "users")).toHaveLength(1);
  const surviving = await t.query(api.workouts.details, {
    workoutId: bobWorkout._id,
  });
  expect(surviving?.workout.likers).toEqual([]);
  expect(surviving?.workout.userId).toBe(bobId);
  expect((await collect(t, "immutableExercises"))[0]!.refCount).toBe(1);
});

test("users.search with an empty query returns the caller's followees", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice", username: "alice" });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });
  await asUser(t, "clerk-alice").mutation(api.users.toggleFollow, {
    userId: bobId,
  });

  const results = await asUser(t, "clerk-alice").query(api.users.search, {
    search: "",
  });

  expect(results.map((u) => u._id)).toEqual([bobId]);
});

test("users.search with an empty query caps followees at 15", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice", username: "alice" });
  const alice = asUser(t, "clerk-alice");
  for (let n = 1; n <= 16; n++) {
    const id = await seedUser(t, {
      externalId: `clerk-followee-${n}`,
      username: `followee${n}`,
    });
    await alice.mutation(api.users.toggleFollow, { userId: id });
  }

  const results = await alice.query(api.users.search, { search: "" });
  expect(results).toHaveLength(15);
});

test("users.search matches by name and username without returning the caller", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, {
    externalId: "clerk-alice",
    username: "alice",
    name: "Alice",
  });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "robert",
    name: "Bob Robertson",
  });

  const byName = await asUser(t, "clerk-alice").query(api.users.search, {
    search: "Bob",
  });
  const byUsername = await asUser(t, "clerk-alice").query(api.users.search, {
    search: "robert",
  });

  expect(byName.map((u) => u._id)).toEqual([bobId]);
  expect(byUsername.map((u) => u._id)).toEqual([bobId]);
});

test("users.search returns [] when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(t.query(api.users.search, { search: "alice" })).resolves.toEqual(
    [],
  );
});

async function finishTestWorkout(
  t: ReturnType<typeof convexTest>,
  externalId: string,
  exerciseId: Awaited<ReturnType<typeof seedExercise>>,
) {
  const user = asUser(t, externalId);
  const activeWorkoutId = await user.mutation(api.activeWorkouts.create, {});
  await user.mutation(api.activeWorkouts.addExercise, {
    workoutId: activeWorkoutId,
    exerciseId,
  });
  await user.mutation(api.activeWorkouts.updateSet, {
    id: activeWorkoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });
  await user.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Workout",
    startTime: BASE_TIME,
    endTime: BASE_TIME + 1_000,
  });
  const workouts = await collect(t, "workouts");
  return workouts[workouts.length - 1]!._id;
}

test("resetTestUserData wipes an E2E user's data but keeps the user", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, {
    externalId: "clerk-alice",
    username: "e2e-owner-test",
    name: "Alice",
    bodyweight: 80,
  });
  await asUser(t, "clerk-alice").mutation(api.users.updateProfile, {
    bio: "Previous test bio",
    link: "example.com",
  });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const aliceWorkoutId = await finishTestWorkout(t, "clerk-alice", bench);
  const bobWorkoutId = await finishTestWorkout(t, "clerk-bob", bench);
  const aliceActiveId = await asUser(t, "clerk-alice").mutation(
    api.activeWorkouts.create,
    {},
  );
  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.addExercise, {
    workoutId: aliceActiveId,
    exerciseId: bench,
  });
  await seedRoutine(t, {
    ownerId: aliceId,
    name: "Push Day",
    exercises: [bench],
  });
  await asUser(t, "clerk-alice").mutation(api.users.toggleFollow, {
    userId: bobId,
  });
  await asUser(t, "clerk-bob").mutation(api.users.toggleFollow, {
    userId: aliceId,
  });
  await asUser(t, "clerk-bob").mutation(api.workouts.toggleLike, {
    workoutId: aliceWorkoutId,
  });
  await asUser(t, "clerk-alice").mutation(api.workouts.toggleLike, {
    workoutId: bobWorkoutId,
  });
  // Self-like: proves toggleLike accepts an own-workout like and the
  // reset still succeeds. The liker edge cascades with the workout
  // deletion, so the likedWorkouts cleanup loop never sees it; the
  // final state is the same as without this like.
  await asUser(t, "clerk-alice").mutation(api.workouts.toggleLike, {
    workoutId: aliceWorkoutId,
  });
  await asUser(t, "clerk-alice").mutation(api.comments.addComment, {
    text: "Alice on Bob's",
    workoutId: bobWorkoutId,
  });
  await asUser(t, "clerk-bob").mutation(api.comments.addComment, {
    text: "Bob on Alice's",
    workoutId: aliceWorkoutId,
  });

  // Sanity: three holds on the shared immutable exercise.
  expect((await collect(t, "immutableExercises"))[0]?.refCount).toBe(3);

  await expect(
    t.mutation(internal.users.resetTestUserData, {
      username: "e2e-owner-test",
    }),
  ).resolves.toBe(true);

  // User record kept; everything else of Alice's is gone, Bob's stays.
  // Profile fields on the record itself are cleared too.
  const aliceAfter = await getDoc(t, "users", aliceId);
  expect(aliceAfter).not.toBeNull();
  expect(aliceAfter?.bio).toBeUndefined();
  expect(aliceAfter?.link).toBeUndefined();
  expect(aliceAfter?.bodyweight).toBeUndefined();
  expect(await collect(t, "workouts")).toHaveLength(1);
  expect(await collect(t, "activeWorkouts")).toHaveLength(0);
  expect(await collect(t, "comments")).toHaveLength(0);
  expect(await collect(t, "routines")).toHaveLength(0);
  expect((await collect(t, "immutableExercises"))[0]?.refCount).toBe(1);
  // Both follow directions and Alice's like on Bob's workout are cleared.
  expect(
    await asUser(t, "clerk-alice").query(api.users.isFollowee, {
      userId: bobId,
    }),
  ).toBe(false);
  expect(
    await asUser(t, "clerk-bob").query(api.users.isFollowee, {
      userId: aliceId,
    }),
  ).toBe(false);
  const bobDetails = await t.query(api.workouts.details, {
    workoutId: bobWorkoutId,
  });
  expect(bobDetails?.workout.likers).toEqual([]);
});

test("purgeTestUserData deletes the user and its data, decrementing refcounts", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, {
    externalId: "clerk-alice",
    username: "e2e-owner-test",
    name: "Alice",
  });
  const bench = await seedExercise(t, { name: "Bench Press" });
  await finishTestWorkout(t, "clerk-alice", bench);

  await expect(
    t.mutation(internal.users.purgeTestUserData, {
      username: "e2e-owner-test",
    }),
  ).resolves.toBe(true);

  expect(await collect(t, "users")).toHaveLength(0);
  expect(await collect(t, "workouts")).toHaveLength(0);
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
});

test("purge/reset refuse unknown and non-E2E usernames", async () => {
  const t = convexTest(schema, modules);
  const carolId = await seedUser(t, {
    externalId: "clerk-carol",
    username: "carol",
    name: "Carol",
  });

  await expect(
    t.mutation(internal.users.purgeTestUserData, {
      username: "e2e-owner-missing",
    }),
  ).resolves.toBe(false);
  await expect(
    t.mutation(internal.users.purgeTestUserData, { username: "carol" }),
  ).resolves.toBe(false);
  await expect(
    t.mutation(internal.users.resetTestUserData, { username: "carol" }),
  ).resolves.toBe(false);
  expect(await getDoc(t, "users", carolId)).not.toBeNull();
});

test("users.pruneWebhookEvents deletes only markers older than the cutoff", async () => {
  const t = convexTest(schema, modules);

  await t.run(async (ctx) => {
    await ctx.db.insert("webhookEvents", {
      eventId: "msg_old",
      type: "user.created",
    });
  });
  // _creationTime has millisecond resolution; separate the inserts so
  // the two rows land on different timestamps.
  await new Promise((resolve) => setTimeout(resolve, 10));
  await t.run(async (ctx) => {
    await ctx.db.insert("webhookEvents", {
      eventId: "msg_new",
      type: "user.updated",
    });
  });

  const rows = await collect(t, "webhookEvents");
  const old = rows.find((r) => r.eventId === "msg_old")!;
  const fresh = rows.find((r) => r.eventId === "msg_new")!;
  expect(fresh._creationTime).toBeGreaterThan(old._creationTime);
  // Cutoff straddles the two rows: only the earlier one is stale.
  const cutoff = old._creationTime + 1;

  await t.mutation(internal.users.pruneWebhookEvents, { cutoff });

  const remaining = await collect(t, "webhookEvents");
  expect(remaining).toHaveLength(1);
  expect(remaining[0]?.eventId).toBe("msg_new");
});

test("users.pruneWebhookEvents deletes at most 500 markers per run", async () => {
  const t = convexTest(schema, modules);

  await t.run(async (ctx) => {
    for (let i = 0; i < 501; i++) {
      await ctx.db.insert("webhookEvents", {
        eventId: `msg_${i}`,
        type: "user.created",
      });
    }
  });

  const rows = await collect(t, "webhookEvents");
  const cutoff = Math.max(...rows.map((r) => r._creationTime)) + 1;

  await t.mutation(internal.users.pruneWebhookEvents, { cutoff });
  expect(await collect(t, "webhookEvents")).toHaveLength(1);

  await t.mutation(internal.users.pruneWebhookEvents, { cutoff });
  expect(await collect(t, "webhookEvents")).toHaveLength(0);
});

test("users.pruneWebhookEvents keeps fresh markers with the default cutoff", async () => {
  const t = convexTest(schema, modules);

  await t.run(async (ctx) => {
    await ctx.db.insert("webhookEvents", {
      eventId: "msg_keep",
      type: "user.created",
    });
  });

  // The cron calls with no cutoff (7-day retention).
  await t.mutation(internal.users.pruneWebhookEvents, {});

  expect(await collect(t, "webhookEvents")).toHaveLength(1);
});
