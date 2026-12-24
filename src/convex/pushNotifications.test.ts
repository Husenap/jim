import { expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { asUser, convexTest, getDoc, modules, seedUser } from "./setup.testing";

const subscription = {
  endpoint: "https://push.example/1",
  expirationTime: null,
  keys: { p256dh: "p256dh-key", auth: "auth-key" },
};

test("pushNotifications.subscribe appends a subscription to the caller", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });

  await asUser(t, "clerk-alice").mutation(api.pushNotifications.subscribe, {
    subscription,
  });

  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([
    subscription,
  ]);
});

test("pushNotifications.subscribe does not deduplicate", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  // TODO: pinning current behaviour — subscribing twice with the same
  // payload stores two entries.
  await alice.mutation(api.pushNotifications.subscribe, { subscription });
  await alice.mutation(api.pushNotifications.subscribe, { subscription });

  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toHaveLength(2);
});

test("pushNotifications.unsubscribe removes a matching subscription", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");
  const other = {
    endpoint: "https://push.example/2",
    expirationTime: null,
    keys: { p256dh: "other-p", auth: "other-a" },
  };

  await alice.mutation(api.pushNotifications.subscribe, { subscription });
  await alice.mutation(api.pushNotifications.subscribe, {
    subscription: other,
  });
  await alice.mutation(api.pushNotifications.unsubscribe, { subscription });

  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([
    other,
  ]);
});

test("pushNotifications.removeInvalidSubscription removes the entry for a user", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  await asUser(t, "clerk-alice").mutation(api.pushNotifications.subscribe, {
    subscription,
  });

  await t.mutation(internal.pushNotifications.removeInvalidSubscription, {
    subscription,
    userId,
  });

  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([]);
});

test("pushNotifications.subscribe throws when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(api.pushNotifications.subscribe, { subscription }),
  ).rejects.toThrow("Can't get current user");
});
