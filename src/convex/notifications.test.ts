import { expect, test } from "vitest";
import type { Id } from "./_generated/dataModel";
import { isWellFormedSubscription, sendNotification } from "./notifications";
import type { MutationCtx } from "./types";
import type { PushSubscription } from "./types";

const validSubscription: PushSubscription & { userId: Id<"users"> } = {
  endpoint: "https://push.example/1",
  expirationTime: null,
  keys: {
    p256dh:
      "BBnYhD2X2mI4oP7qR8sT1uV3wX5yZ7aB9cD1eF3gH5iJ7kL9mN1oP3qR5sT7uV9wX1yZ3aB5cD7eF9gHABCDEFG",
    auth: "aBcDeFgHiJkLmNoPqRsTuV",
  },
  userId: "users:1" as Id<"users">,
};

test("isWellFormedSubscription accepts validator-shaped entries", () => {
  expect(isWellFormedSubscription(validSubscription)).toBe(true);
  expect(
    isWellFormedSubscription({ ...validSubscription, expirationTime: 123 }),
  ).toBe(true);
  expect(
    isWellFormedSubscription({
      ...validSubscription,
      expirationTime: undefined,
    }),
  ).toBe(true);
  const { expirationTime: _omitted, ...noExpiration } = validSubscription;
  expect(isWellFormedSubscription(noExpiration)).toBe(true);
});

test("isWellFormedSubscription rejects legacy malformed stored entries", () => {
  expect(isWellFormedSubscription(null)).toBe(false);
  expect(isWellFormedSubscription(undefined)).toBe(false);
  expect(isWellFormedSubscription("https://push.example/1")).toBe(false);
  expect(isWellFormedSubscription({ endpoint: "https://push.example/1" })).toBe(
    false,
  );
  expect(
    isWellFormedSubscription({ ...validSubscription, keys: { p256dh: "x" } }),
  ).toBe(false);
  expect(isWellFormedSubscription({ ...validSubscription, endpoint: 42 })).toBe(
    false,
  );
  expect(
    isWellFormedSubscription({ ...validSubscription, expirationTime: "soon" }),
  ).toBe(false);
  // Convex v.object rejects unknown properties, so extra keys poison
  // the batch just like missing ones.
  expect(isWellFormedSubscription({ ...validSubscription, extra: 1 })).toBe(
    false,
  );
  expect(
    isWellFormedSubscription({
      ...validSubscription,
      keys: { ...validSubscription.keys, extra: "x" },
    }),
  ).toBe(false);
  expect(isWellFormedSubscription({ ...validSubscription, userId: "" })).toBe(
    false,
  );
  const { userId: _omitted, ...noUserId } = validSubscription;
  expect(isWellFormedSubscription(noUserId)).toBe(false);
});

function fakeCtx() {
  const calls: unknown[][] = [];
  const ctx = {
    scheduler: {
      runAfter: async (...args: unknown[]) => {
        calls.push(args);
      },
    },
  } as unknown as MutationCtx;
  return { ctx, calls };
}

test("sendNotification drops malformed entries instead of poisoning the batch", async () => {
  const { ctx, calls } = fakeCtx();
  const secondValid = {
    ...validSubscription,
    endpoint: "https://push.example/2",
  };

  await sendNotification(
    ctx,
    [
      validSubscription,
      null as unknown as typeof validSubscription,
      {
        endpoint: "https://push.example/bad",
      } as unknown as typeof validSubscription,
      secondValid,
    ],
    { title: "Jim", body: "hello" },
  );

  expect(calls).toHaveLength(1);
  const scheduledArgs = calls[0]![2] as {
    subscriptions: unknown[];
    payload: string;
  };
  expect(scheduledArgs.subscriptions).toEqual([validSubscription, secondValid]);
  expect(JSON.parse(scheduledArgs.payload)).toEqual({
    title: "Jim",
    body: "hello",
  });
});

test("sendNotification schedules nothing when every entry is malformed", async () => {
  const { ctx, calls } = fakeCtx();

  await sendNotification(ctx, [null as unknown as typeof validSubscription], {
    title: "Jim",
  });
  await sendNotification(ctx, [], { title: "Jim" });

  expect(calls).toHaveLength(0);
});
