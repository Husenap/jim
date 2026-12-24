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
  seedUser,
} from "./setup.testing";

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
  expect(followers.map((u) => u._id)).toEqual([aliceId]);

  await alice.mutation(api.users.toggleFollow, { userId: bobId });
  expect(await alice.query(api.users.isFollowee, { userId: bobId })).toBe(
    false,
  );
});

test("users.toggleFollow is a silent no-op when unauthenticated", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });

  // convex-test serialises an undefined handler return as null.
  await expect(
    t.mutation(api.users.toggleFollow, { userId: bobId }),
  ).resolves.toBeNull();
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

// The handler only reads id/username/image_url/first_name/last_name, and
// the arg validator is v.any(), but the generated types demand a full
// UserJSON — cast the partial payload.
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

test("users.upsertFromClerk patches an existing user and resets pushSubscriptions", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, {
    externalId: "clerk-alice",
    username: "alice",
    name: "Alice",
  });
  await asUser(t, "clerk-alice").mutation(api.pushNotifications.subscribe, {
    subscription: {
      endpoint: "https://push.example/1",
      keys: { p256dh: "p", auth: "a" },
    },
  });
  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toHaveLength(1);

  // TODO: pinning current behaviour — every upsert wipes stored push
  // subscriptions, not just on first creation.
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
    pushSubscriptions: [],
  });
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

  // TODO: pinning current behaviour — userByExternalId uses getX, so the
  // null branch in deleteFromClerk is unreachable and unknown ids throw.
  await expect(
    t.mutation(internal.users.deleteFromClerk, { clerkUserId: "nope" }),
  ).rejects.toThrow();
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

test("users.search throws when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(t.query(api.users.search, { search: "alice" })).rejects.toThrow(
    "Can't get current user",
  );
});
