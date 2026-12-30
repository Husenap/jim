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
      // Deliberately malformed: the v.any() arg must be rejected by the
      // handler's shape check, not by the type system.
      subscription: null as unknown as typeof subscription,
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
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
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([]);
});

test("pushNotifications.subscribe rejects private IP-literal endpoints and padded keys", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  for (const endpoint of [
    "https://127.0.0.1/1",
    "https://10.0.0.5/1",
    "https://192.168.1.20/1",
    "https://172.16.0.9/1",
    "https://[::1]/1",
    "https://[fe80::1]/1",
    "https://localhost/1",
    // IPv4-mapped / IPv4-compatible IPv6 canonicalize to hex groups.
    "https://[::ffff:127.0.0.1]/1",
    "https://[::ffff:192.168.0.1]/1",
    "https://[::127.0.0.1]/1",
    "https://[::ffff:7f00:1]/1",
    "https://100.64.0.5/1",
    "https://192.0.2.10/1",
    "https://198.18.0.5/1",
    "https://198.19.0.5/1",
    "https://[64:ff9b::7f00:1]/1",
    "https://[64:ff9b:1::7f00:1]/1",
    // /48 split form: 127.0.0.1 in groups 3–5, public last-32.
    "https://[64:ff9b:1:7f00:0:100:808:808]/1",
    "https://[2002:7f00:1::]/1",
    "https://localhost./1",
    "https://app.localhost/1",
  ]) {
    await expect(
      alice.mutation(api.pushNotifications.subscribe, {
        subscription: { ...subscription, endpoint },
      }),
    ).rejects.toThrow(/endpoint and auth\/p256dh/);
  }
  // Padded base64url decodes to fewer bytes than the real key lengths.
  await expect(
    alice.mutation(api.pushNotifications.subscribe, {
      subscription: {
        ...subscription,
        keys: {
          ...subscription.keys,
          auth: `${subscription.keys.auth.slice(0, 20)}==`,
        },
      },
    }),
  ).rejects.toThrow(/endpoint and auth\/p256dh/);
  expect((await getDoc(t, "users", userId))?.pushSubscriptions).toEqual([]);
});

test("pushNotifications.subscribe allows public IPv4-embedding endpoints", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  for (const endpoint of [
    "https://198.17.0.5/1",
    "https://198.20.0.5/1",
    "https://[64:ff9b::808:808]/1",
    // Canonical /48 split form for 8.8.8.8.
    "https://[64:ff9b:1:808:8:800::]/1",
    "https://[2002:808:808::]/1",
  ]) {
    await alice.mutation(api.pushNotifications.subscribe, {
      subscription: { ...subscription, endpoint },
    });
  }
  expect(
    (await getDoc(t, "users", userId))?.pushSubscriptions.map(
      (s: { endpoint: string }) => s.endpoint,
    ),
  ).toHaveLength(5);
});

test("pushNotifications.subscribe throws when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(api.pushNotifications.subscribe, { subscription }),
  ).rejects.toThrow("Can't get current user");
});
