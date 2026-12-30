import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import {
  asUser,
  collect,
  convexTest,
  modules,
  seedUser,
} from "./setup.testing";

test("sickLeaves.create and get round-trip the caller's ranges", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.sickLeaves.create, {
    startTime: Date.UTC(2024, 0, 1),
    endTime: Date.UTC(2024, 0, 2),
  });

  expect(await alice.query(api.sickLeaves.get, {})).toEqual([
    {
      id: expect.any(String),
      startTime: Date.UTC(2024, 0, 1),
      endTime: Date.UTC(2024, 0, 2),
    },
  ]);
});

test("sickLeaves.remove deletes only the owner's leave", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.sickLeaves.create, {
    startTime: Date.UTC(2024, 0, 1),
    endTime: Date.UTC(2024, 0, 2),
  });
  const leaveId = (await collect(t, "sickLeaves"))[0]!._id;

  // TODO: pinning current behaviour — remove silently returns for
  // non-owners instead of throwing.
  await asUser(t, "clerk-bob").mutation(api.sickLeaves.remove, { id: leaveId });
  expect(await collect(t, "sickLeaves")).toHaveLength(1);

  await alice.mutation(api.sickLeaves.remove, { id: leaveId });
  expect(await collect(t, "sickLeaves")).toHaveLength(0);
});

test("sickLeaves.create accepts a single day (endTime === startTime)", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.sickLeaves.create, {
    startTime: Date.UTC(2024, 0, 1),
    endTime: Date.UTC(2024, 0, 1),
  });

  expect(await alice.query(api.sickLeaves.get, {})).toEqual([
    {
      id: expect.any(String),
      startTime: Date.UTC(2024, 0, 1),
      endTime: Date.UTC(2024, 0, 1),
    },
  ]);
});

test("sickLeaves.create rejects non-finite and reversed ranges", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  await expect(
    alice.mutation(api.sickLeaves.create, { startTime: 3, endTime: 2 }),
  ).rejects.toThrow(/endTime/);
  await expect(
    alice.mutation(api.sickLeaves.create, {
      startTime: Number.NaN,
      endTime: 2,
    }),
  ).rejects.toThrow(/finite/);
});

test("sickLeaves.create rejects ranges before 2020-01-01 and future endTimes", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  await expect(
    alice.mutation(api.sickLeaves.create, {
      startTime: Date.UTC(2019, 11, 31),
      endTime: Date.UTC(2020, 0, 1),
    }),
  ).rejects.toThrow(/2020-01-01/);
  await expect(
    alice.mutation(api.sickLeaves.create, {
      startTime: Date.UTC(2024, 0, 1),
      endTime: Date.now() + 60_000,
    }),
  ).rejects.toThrow(/future/);
});

test("sickLeaves mutations throw when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(api.sickLeaves.create, {
      startTime: Date.UTC(2024, 0, 1),
      endTime: Date.UTC(2024, 0, 2),
    }),
  ).rejects.toThrow("Can't get current user");
  await expect(t.query(api.sickLeaves.get, {})).rejects.toThrow(
    "Can't get current user",
  );
});
