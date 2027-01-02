import { expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import {
  asUser,
  convexTest,
  getDoc,
  modules,
  runCtx,
  seedUser,
} from "./setup.testing";

const subscription = {
  endpoint: "https://push.example/1",
  expirationTime: null,
  keys: {
    p256dh:
      "BBnYhD2X2mI4oP7qR8sT1uV3wX5yZ7aB9cD1eF3gH5iJ7kL9mN1oP3qR5sT7uV9wX1yZ3aB5cD7eF9gHABCDEFG",
    auth: "aBcDeFgHiJkLmNoPqRsTuV",
  },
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

test("pushNotifications.subscribe deduplicates by endpoint and keys", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.pushNotifications.subscribe, { subscription });
  // Same endpoint + keys, different expirationTime: still one entry.
  await alice.mutation(api.pushNotifications.subscribe, {
    subscription: { ...subscription, expirationTime: 123 },
  });

  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([
    { ...subscription, expirationTime: 123 },
  ]);
});

test("pushNotifications.unsubscribe ignores expirationTime when matching", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.pushNotifications.subscribe, { subscription });
  await alice.mutation(api.pushNotifications.unsubscribe, {
    subscription: { ...subscription, expirationTime: undefined },
  });

  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([]);
});

test("pushNotifications.unsubscribe removes a matching subscription", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");
  const other = {
    endpoint: "https://push.example/2",
    expirationTime: null,
    keys: {
      p256dh:
        "CCcDeFgHiJkLmNoPqRsTuVwXyZ1aB3cD5eF7gH9iJ1kL3mN5oP7qR9sT1uV3wX5yZ7aB9cD1eF3gH5iABCDEFGH",
      auth: "wXyZaBcDeFgHiJkLmNoPqr",
    },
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

test("pushNotifications.removeInvalidSubscription tolerates stored entries without keys", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  // Deliberately malformed: a legacy stored entry predating the
  // shape check in subscribe/unsubscribe. Same endpoint as
  // `subscription` so the endpoint check passes and the missing
  // `keys` is actually dereferenced (a different endpoint would
  // short-circuit before ever reaching it).
  const malformed = {
    endpoint: subscription.endpoint,
  } as unknown as typeof subscription;

  await t.run(async (ctx) => {
    const user = await (await runCtx(ctx)).table("users").getX(userId);
    user.pushSubscriptions = [malformed, subscription];
    await user.patch(user);
  });

  await t.mutation(internal.pushNotifications.removeInvalidSubscription, {
    subscription,
    userId,
  });

  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([
    malformed,
  ]);
});

test("pushNotifications.removeInvalidSubscription does not throw on a malformed argument", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  await asUser(t, "clerk-alice").mutation(api.pushNotifications.subscribe, {
    subscription,
  });

  // Same endpoint, no keys: must not match the stored entry or throw.
  await t.mutation(internal.pushNotifications.removeInvalidSubscription, {
    subscription: {
      endpoint: subscription.endpoint,
    } as unknown as typeof subscription,
    userId,
  });

  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([
    subscription,
  ]);
});

test("pushNotifications.removeInvalidSubscription tolerates null entries and arguments", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });

  await t.run(async (ctx) => {
    const user = await (await runCtx(ctx)).table("users").getX(userId);
    user.pushSubscriptions = [
      null,
      subscription,
    ] as unknown as typeof user.pushSubscriptions;
    await user.patch(user);
  });

  // A null stored entry does not throw and does not match a
  // well-formed argument.
  await t.mutation(internal.pushNotifications.removeInvalidSubscription, {
    subscription,
    userId,
  });
  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([null]);

  // A null argument matches (and removes) the null stored entry.
  await t.mutation(internal.pushNotifications.removeInvalidSubscription, {
    subscription: null as unknown as typeof subscription,
    userId,
  });
  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([]);
});

test("pushNotifications subscribe/unsubscribe reject malformed subscriptions before auth", async () => {
  const t = convexTest(schema, modules);

  // Unauthenticated: the shape check must fire before the auth lookup.
  await expect(
    t.mutation(api.pushNotifications.subscribe, {
      subscription: { ...subscription, endpoint: "" },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  await expect(
    t.mutation(api.pushNotifications.unsubscribe, {
      subscription: { ...subscription, keys: { p256dh: "p", auth: "" } },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  await expect(
    t.mutation(api.pushNotifications.subscribe, {
      // Deliberately malformed: the real PushSubscriptionValidator arg
      // must reject it before the handler runs, not by the type system.
      subscription: null as unknown as typeof subscription,
    }),
  ).rejects.toThrow(/Validator error|Cannot convert/);
});

test("pushNotifications subscribe/unsubscribe reject non-https endpoints and implausible keys", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: { ...subscription, endpoint: "http://push.example/1" },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: { ...subscription, endpoint: "not a url" },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: {
        ...subscription,
        keys: { ...subscription.keys, auth: "short" },
      },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: {
        ...subscription,
        keys: { ...subscription.keys, p256dh: "not base64url!!!" },
      },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  // Over-length keys are rejected too (exact 22/87 lengths, not minima).
  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: {
        ...subscription,
        keys: { ...subscription.keys, auth: `${subscription.keys.auth}A` },
      },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: {
        ...subscription,
        keys: { ...subscription.keys, p256dh: `${subscription.keys.p256dh}A` },
      },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  // Credentialed endpoint and a non-finite expirationTime are rejected.
  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: {
        ...subscription,
        endpoint: "https://user:secret@push.example/1",
      },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: {
        ...subscription,
        expirationTime: "tomorrow" as unknown as number,
      },
    }),
  ).rejects.toThrow(/Validator error/);
  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([]);
});

test("pushNotifications.mySubscriptions returns the caller's subscriptions only", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice", username: "alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob" });

  await asUser(t, "clerk-alice").mutation(api.pushNotifications.subscribe, {
    subscription,
  });
  await asUser(t, "clerk-bob").mutation(api.pushNotifications.subscribe, {
    subscription: { ...subscription, endpoint: "https://push.example/2" },
  });

  await expect(
    asUser(t, "clerk-alice").query(api.pushNotifications.mySubscriptions, {}),
  ).resolves.toEqual([subscription]);
  await expect(
    asUser(t, "clerk-bob").query(api.pushNotifications.mySubscriptions, {}),
  ).resolves.toEqual([{ ...subscription, endpoint: "https://push.example/2" }]);
});

test("pushNotifications.mySubscriptions returns [] when unauthenticated or unsynced", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.query(api.pushNotifications.mySubscriptions, {}),
  ).resolves.toEqual([]);
  // Identity with no users row yet.
  await expect(
    asUser(t, "clerk-unknown").query(api.pushNotifications.mySubscriptions, {}),
  ).resolves.toEqual([]);
});

test("pushNotifications.subscribe throws when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(api.pushNotifications.subscribe, { subscription }),
  ).rejects.toThrow("Can't get current user");
});

function subFor(n: number) {
  return { ...subscription, endpoint: `https://push.example/${n}` };
}

test("pushNotifications.subscribe caps subscriptions at 10, dropping the oldest", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");
  for (let n = 1; n <= 11; n++) {
    await alice.mutation(api.pushNotifications.subscribe, {
      subscription: subFor(n),
    });
  }
  const stored = (await getDoc(t, "users", userId))?.pushSubscriptions ?? [];
  expect(stored).toHaveLength(10);
  expect(stored[0]?.endpoint).toBe("https://push.example/2");
  expect(stored[9]?.endpoint).toBe("https://push.example/11");
});

test("pushNotifications.subscribe dedups first: re-subscribing never evicts an unrelated entry", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");
  for (let n = 1; n <= 10; n++) {
    await alice.mutation(api.pushNotifications.subscribe, {
      subscription: subFor(n),
    });
  }
  // Re-subscribe an existing endpoint while at the cap: count stays 10
  // and no unrelated entry is dropped.
  await alice.mutation(api.pushNotifications.subscribe, {
    subscription: subFor(1),
  });
  const stored = (await getDoc(t, "users", userId))?.pushSubscriptions ?? [];
  expect(stored).toHaveLength(10);
  expect(stored.map((s: { endpoint: string }) => s.endpoint)).toContain(
    "https://push.example/1",
  );
  expect(stored.map((s: { endpoint: string }) => s.endpoint)).toContain(
    "https://push.example/10",
  );
});
