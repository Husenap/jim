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
    startTime: 1_000,
    endTime: 2_000,
  });

  expect(await alice.query(api.sickLeaves.get, {})).toEqual([
    { id: expect.any(String), startTime: 1_000, endTime: 2_000 },
  ]);
});

test("sickLeaves.remove deletes only the owner's leave", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.sickLeaves.create, {
    startTime: 1_000,
    endTime: 2_000,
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

  await alice.mutation(api.sickLeaves.create, { startTime: 2, endTime: 2 });

  expect(await alice.query(api.sickLeaves.get, {})).toEqual([
    { id: expect.any(String), startTime: 2, endTime: 2 },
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

test("sickLeaves mutations throw when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(api.sickLeaves.create, { startTime: 1, endTime: 2 }),
  ).rejects.toThrow("Can't get current user");
  await expect(t.query(api.sickLeaves.get, {})).rejects.toThrow(
    "Can't get current user",
  );
});
