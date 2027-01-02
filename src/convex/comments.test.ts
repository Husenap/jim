import { expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import type { PushSubscription } from "./types";
import {
  asUser,
  collect,
  convexTest,
  modules,
  runCtx,
  seedExercise,
  seedUser,
} from "./setup.testing";

const SUBSCRIPTION = {
  endpoint: "https://push.example/sub",
  expirationTime: null,
  keys: { p256dh: "p256dh", auth: "auth" },
};

async function seedSubscribedUser(
  t: ReturnType<typeof convexTest>,
  externalId: string,
  username: string,
  name: string,
) {
  return await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    return await ctx.table("users").insert({
      username,
      name,
      externalId,
      // Stored entries carry a `userId` (sendNotification overwrites it
      // with the genuine `_id`); the field validator itself is
      // `PushSubscription`, so cast the seeded entry.
      pushSubscriptions: [
        { ...SUBSCRIPTION, userId: "pending" } as PushSubscription,
      ],
    });
  });
}

async function scheduledPayloads(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const jobs = await ctx.db.system
      .query("_scheduled_functions" as never)
      .collect();
    return jobs
      .map((job) => {
        const args = (
          job as { args?: { payload?: unknown; subscriptions?: unknown }[] }
        ).args?.[0];
        if (typeof args?.payload !== "string") return null;
        const subscriptions = Array.isArray(args.subscriptions)
          ? args.subscriptions
          : [];
        return {
          title: (JSON.parse(args.payload) as { title: string }).title,
          recipientIds: subscriptions
            .map((s) => (s as { userId?: unknown }).userId)
            .filter((id): id is Id<"users"> => typeof id === "string"),
        };
      })
      .filter(
        (entry): entry is { title: string; recipientIds: Id<"users">[] } =>
          entry !== null,
      );
  });
}

// Workouts.create rejects startTimes before 2020-01-01 or in the
// future, so fixtures use a fixed past timestamp.
const BASE_TIME = Date.UTC(2024, 0, 1, 12);

async function finishWorkout(
  t: ReturnType<typeof convexTest>,
  externalId: string,
  exerciseId: Id<"exercises">,
) {
  const alice = asUser(t, externalId);
  const activeWorkoutId = await alice.mutation(api.activeWorkouts.create, {});
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId: activeWorkoutId,
    exerciseId,
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: activeWorkoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });
  await alice.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Workout",
    startTime: BASE_TIME,
    endTime: BASE_TIME + 1_000,
  });
  return (await collect(t, "workouts"))[0]!._id;
}

test("comments.addComment stores a trimmed comment by the caller", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  await asUser(t, "clerk-alice").mutation(api.comments.addComment, {
    text: "  Great session!  ",
    workoutId,
  });

  expect(await collect(t, "comments")).toEqual([
    expect.objectContaining({
      text: "Great session!",
      workoutId,
      authorId: aliceId,
    }),
  ]);
});

test("comments.addComment rejects empty and whitespace-only text", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  for (const text of ["", "   "]) {
    await expect(
      asUser(t, "clerk-alice").mutation(api.comments.addComment, {
        text,
        workoutId,
      }),
    ).rejects.toThrow(/must not be empty/);
  }
  expect(await collect(t, "comments")).toHaveLength(0);
});

test("comments.addComment notifies prior commenters and the owner, not the author", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedSubscribedUser(t, "clerk-alice", "alice", "Alice");
  const bobId = await seedSubscribedUser(t, "clerk-bob", "bob", "Bob");
  const carolId = await seedSubscribedUser(t, "clerk-carol", "carol", "Carol");
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  // Bob and Carol are prior commenters; Carol comments twice.
  await asUser(t, "clerk-bob").mutation(api.comments.addComment, {
    text: "Nice!",
    workoutId,
  });
  await asUser(t, "clerk-carol").mutation(api.comments.addComment, {
    text: "Agreed",
    workoutId,
  });
  await asUser(t, "clerk-carol").mutation(api.comments.addComment, {
    text: "Still thinking about it",
    workoutId,
  });

  const before = await scheduledPayloads(t);
  await asUser(t, "clerk-bob").mutation(api.comments.addComment, {
    text: "Second thought",
    workoutId,
  });
  const after = await scheduledPayloads(t);
  const newPayloads = after.slice(before.length);

  // Owner (Alice) gets the owner wording; prior commenter Carol gets
  // the "also commented" wording naming Bob and Alice. Bob (the new
  // author) gets nothing, and Carol appears exactly once despite
  // having commented twice (recipient-level assertion, not just
  // titles).
  expect(newPayloads).toHaveLength(2);
  const byTitle = new Map(newPayloads.map((p) => [p.title, p.recipientIds]));
  expect(byTitle.get("Bob commented on your workout!")).toEqual([aliceId]);
  expect(byTitle.get("Bob also commented on Alice's workout")).toEqual([
    carolId,
  ]);
  expect(newPayloads.flatMap((p) => p.recipientIds)).not.toContain(bobId);
});

test("comments.addComment by the owner notifies prior commenters, not the owner", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedSubscribedUser(t, "clerk-alice", "alice", "Alice");
  const bobId = await seedSubscribedUser(t, "clerk-bob", "bob", "Bob");
  const carolId = await seedSubscribedUser(t, "clerk-carol", "carol", "Carol");
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  await asUser(t, "clerk-bob").mutation(api.comments.addComment, {
    text: "Nice!",
    workoutId,
  });
  await asUser(t, "clerk-carol").mutation(api.comments.addComment, {
    text: "Agreed",
    workoutId,
  });

  const before = await scheduledPayloads(t);
  await asUser(t, "clerk-alice").mutation(api.comments.addComment, {
    text: "Thanks!",
    workoutId,
  });
  const newPayloads = (await scheduledPayloads(t)).slice(before.length);

  // No owner notification (author is the owner); a single
  // prior-commenter notification goes to both Bob and Carol.
  expect(newPayloads).toHaveLength(1);
  expect(newPayloads[0]?.title).toBe("Alice also commented on Alice's workout");
  expect(newPayloads[0]?.recipientIds.sort()).toEqual([bobId, carolId].sort());
  expect(newPayloads.flatMap((p) => p.recipientIds)).not.toContain(aliceId);
});

test("comments.addComment skips a deleted prior commenter", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedSubscribedUser(t, "clerk-alice", "alice", "Alice");
  await seedSubscribedUser(t, "clerk-bob", "bob", "Bob");
  const carolId = await seedSubscribedUser(t, "clerk-carol", "carol", "Carol");
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  await asUser(t, "clerk-bob").mutation(api.comments.addComment, {
    text: "Nice!",
    workoutId,
  });
  await asUser(t, "clerk-carol").mutation(api.comments.addComment, {
    text: "Agreed",
    workoutId,
  });
  await t.run(async (ctx) => {
    await ctx.db.delete("users", carolId);
  });

  const before = await scheduledPayloads(t);
  await asUser(t, "clerk-bob").mutation(api.comments.addComment, {
    text: "Second thought",
    workoutId,
  });
  const newPayloads = (await scheduledPayloads(t)).slice(before.length);

  // Only the owner notification survives: Carol's row is gone, so
  // she is filtered out rather than crashing the mutation.
  expect(newPayloads).toHaveLength(1);
  expect(newPayloads[0]?.recipientIds).toEqual([aliceId]);
});

test("comments.addComment still stores the comment when the owner row is missing", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedSubscribedUser(t, "clerk-alice", "alice", "Alice");
  await seedSubscribedUser(t, "clerk-bob", "bob", "Bob");
  const carolId = await seedSubscribedUser(t, "clerk-carol", "carol", "Carol");
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  await asUser(t, "clerk-bob").mutation(api.comments.addComment, {
    text: "Nice!",
    workoutId,
  });
  await asUser(t, "clerk-carol").mutation(api.comments.addComment, {
    text: "Agreed",
    workoutId,
  });
  await t.run(async (ctx) => {
    await ctx.db.delete("users", aliceId);
  });

  const before = await scheduledPayloads(t);
  await asUser(t, "clerk-bob").mutation(api.comments.addComment, {
    text: "Still here?",
    workoutId,
  });
  const newPayloads = (await scheduledPayloads(t)).slice(before.length);

  expect(await collect(t, "comments")).toHaveLength(3);
  // No owner notification to send; the prior commenter still hears
  // about it, with the owner-less fallback title.
  expect(newPayloads).toHaveLength(1);
  expect(newPayloads[0]?.title).toBe("Bob also commented on a workout");
  expect(newPayloads[0]?.recipientIds).toEqual([carolId]);
});

test("comments.addComment throws when unauthenticated", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  await expect(
    t.mutation(api.comments.addComment, { text: "Hi", workoutId }),
  ).rejects.toThrow("Can't get current user");
});

test("comments.addComment throws for an unknown workout", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);
  await asUser(t, "clerk-alice").mutation(api.workouts.remove, {
    workoutId,
  });

  await expect(
    asUser(t, "clerk-alice").mutation(api.comments.addComment, {
      text: "Hi",
      workoutId,
    }),
  ).rejects.toThrow();
});
