import { Webhook } from "svix";
import { afterEach, beforeEach, expect, test } from "vitest";
import schema from "./schema";
import { collect, convexTest, modules } from "./setup.testing";

const SECRET = "whsec_" + "A".repeat(32);
const WRONG_SECRET = "whsec_" + "B".repeat(32);

const previousSecret = process.env.CLERK_WEBHOOK_SECRET;

beforeEach(() => {
  process.env.CLERK_WEBHOOK_SECRET = SECRET;
});

afterEach(() => {
  if (previousSecret === undefined) {
    delete process.env.CLERK_WEBHOOK_SECRET;
  } else {
    process.env.CLERK_WEBHOOK_SECRET = previousSecret;
  }
});

function signedInit(
  eventId: string,
  payload: unknown,
  secret: string = SECRET,
): RequestInit {
  const body = JSON.stringify(payload);
  const timestamp = new Date();
  return {
    method: "POST",
    headers: {
      "svix-id": eventId,
      "svix-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
      "svix-signature": new Webhook(secret).sign(eventId, timestamp, body),
      "content-type": "application/json",
    },
    body,
  };
}

const clerkUserData = {
  id: "user_123",
  username: "alice",
  first_name: "Alice",
  last_name: "Liddell",
  image_url: "https://example.com/alice.png",
  // Extra properties Clerk sends that the strict upsert validator
  // would reject if they were passed through unpicked.
  object: "user",
  has_image: true,
  email_addresses: [{ email_address: "alice@example.com" }],
  public_metadata: { role: "admin" },
};

test("clerk webhook returns 500 when CLERK_WEBHOOK_SECRET is unset", async () => {
  const t = convexTest(schema, modules);
  delete process.env.CLERK_WEBHOOK_SECRET;

  const response = await t.fetch("/clerk-users-webhook", {
    method: "POST",
    body: JSON.stringify({ type: "user.created", data: clerkUserData }),
  });

  expect(response.status).toBe(500);
});

test("clerk webhook returns 400 for a bad signature", async () => {
  const t = convexTest(schema, modules);

  const response = await t.fetch(
    "/clerk-users-webhook",
    signedInit(
      "msg_bad",
      { type: "user.created", data: clerkUserData },
      WRONG_SECRET,
    ),
  );

  expect(response.status).toBe(400);
  expect(await collect(t, "users")).toHaveLength(0);
});

test("clerk webhook returns 400 for a signed payload without data.id", async () => {
  const t = convexTest(schema, modules);

  const missingData = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_no_data", { type: "user.created" }),
  );
  expect(missingData.status).toBe(400);

  const missingId = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_no_id", { type: "user.deleted", data: {} }),
  );
  expect(missingId.status).toBe(400);

  const emptyId = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_empty_id", { type: "user.deleted", data: { id: "" } }),
  );
  expect(emptyId.status).toBe(400);

  const emptyDeletedUserId = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_empty_deleted_id", {
      type: "user.merged",
      data: { user: { id: "user_123" }, deleted_user: { id: "" } },
    }),
  );
  expect(emptyDeletedUserId.status).toBe(400);

  expect(await collect(t, "users")).toHaveLength(0);
  expect(await collect(t, "webhookEvents")).toHaveLength(0);
});

test("clerk webhook returns 400 for wrong-typed optional user fields", async () => {
  const t = convexTest(schema, modules);

  // The strict upsert validator allows only string | null | absent for
  // these fields; a wrong type must be rejected here, not throw (500)
  // out of the mutation.
  for (const type of ["user.created", "user.updated"] as const) {
    for (const [field, value] of [
      ["username", 42],
      ["first_name", { nested: true }],
      ["last_name", true],
      ["image_url", ["https://example.com/x.png"]],
    ] as const) {
      const response = await t.fetch(
        "/clerk-users-webhook",
        signedInit(`msg_bad_${type}_${field}`, {
          type,
          data: { id: "user_123", [field]: value },
        }),
      );
      expect(response.status).toBe(400);
    }
  }

  expect(await collect(t, "users")).toHaveLength(0);
  expect(await collect(t, "webhookEvents")).toHaveLength(0);
});

test("clerk webhook user.created picks only the fields upsertFromClerk reads", async () => {
  const t = convexTest(schema, modules);

  const response = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_created", { type: "user.created", data: clerkUserData }),
  );

  expect(response.status).toBe(200);
  const users = await collect(t, "users");
  expect(users).toHaveLength(1);
  expect(users[0]?.externalId).toBe("user_123");
  expect(users[0]?.username).toBe("alice");
  expect(users[0]?.name).toBe("Alice Liddell");
  expect(users[0]?.imageURL).toBe("https://example.com/alice.png");
  expect(users[0]?.pushSubscriptions).toEqual([]);
});

test("clerk webhook user.updated patches the existing user", async () => {
  const t = convexTest(schema, modules);
  await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_created", { type: "user.created", data: clerkUserData }),
  );

  const response = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_updated", {
      type: "user.updated",
      data: { ...clerkUserData, username: "alice2" },
    }),
  );

  expect(response.status).toBe(200);
  const users = await collect(t, "users");
  expect(users).toHaveLength(1);
  expect(users[0]?.username).toBe("alice2");
});

test("clerk webhook ignores a repeat delivery with the same svix-id", async () => {
  const t = convexTest(schema, modules);
  const init = signedInit("msg_dup", {
    type: "user.created",
    data: clerkUserData,
  });

  expect((await t.fetch("/clerk-users-webhook", init)).status).toBe(200);
  expect((await t.fetch("/clerk-users-webhook", init)).status).toBe(200);

  expect(await collect(t, "users")).toHaveLength(1);
  expect(await collect(t, "webhookEvents")).toHaveLength(1);
});

test("clerk webhook user.deleted removes the user", async () => {
  const t = convexTest(schema, modules);
  await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_created", { type: "user.created", data: clerkUserData }),
  );

  const response = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_deleted", {
      type: "user.deleted",
      data: { id: "user_123" },
    }),
  );

  expect(response.status).toBe(200);
  expect(await collect(t, "users")).toHaveLength(0);
});

test("clerk webhook user.merged purges the deleted_user account", async () => {
  const t = convexTest(schema, modules);
  await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_created", { type: "user.created", data: clerkUserData }),
  );

  // Clerk sends no top-level data.id on a merge: data.user survives and
  // data.deleted_user is the removed account. The survivor is synced by
  // the separate user.updated/user.deleted deliveries Clerk also sends,
  // so the merge only needs to purge the deleted account.
  const response = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_merged", {
      type: "user.merged",
      data: { user: { id: "user_survivor" }, deleted_user: { id: "user_123" } },
    }),
  );

  expect(response.status).toBe(200);
  expect(await collect(t, "users")).toHaveLength(0);
});

test("clerk webhook user.merged without a deleted_user id returns 400", async () => {
  const t = convexTest(schema, modules);

  const missingDeletedUser = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_merged_no_deleted", {
      type: "user.merged",
      data: { user: { id: "user_123" } },
    }),
  );
  expect(missingDeletedUser.status).toBe(400);

  const nonStringId = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_merged_bad_id", {
      type: "user.merged",
      data: { user: { id: "user_123" }, deleted_user: { id: 42 } },
    }),
  );
  expect(nonStringId.status).toBe(400);

  expect(await collect(t, "users")).toHaveLength(0);
  expect(await collect(t, "webhookEvents")).toHaveLength(0);
});

test("clerk webhook user.merged then user.deleted for the same account both succeed", async () => {
  const t = convexTest(schema, modules);
  await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_created", { type: "user.created", data: clerkUserData }),
  );

  // Clerk delivers a merge as user.merged alongside user.deleted for
  // the removed account, with distinct svix-ids and no order guarantee.
  // The second delivery must be a no-op, not a throw.
  const merged = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_merged_first", {
      type: "user.merged",
      data: { user: { id: "user_survivor" }, deleted_user: { id: "user_123" } },
    }),
  );
  expect(merged.status).toBe(200);
  const deleted = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_deleted_second", {
      type: "user.deleted",
      data: { id: "user_123" },
    }),
  );
  expect(deleted.status).toBe(200);
  expect(await collect(t, "users")).toHaveLength(0);
});

test("clerk webhook user.deleted then user.merged for the same account both succeed", async () => {
  const t = convexTest(schema, modules);
  await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_created", { type: "user.created", data: clerkUserData }),
  );

  const deleted = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_deleted_first", {
      type: "user.deleted",
      data: { id: "user_123" },
    }),
  );
  expect(deleted.status).toBe(200);
  const merged = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_merged_second", {
      type: "user.merged",
      data: { user: { id: "user_survivor" }, deleted_user: { id: "user_123" } },
    }),
  );
  expect(merged.status).toBe(200);
  expect(await collect(t, "users")).toHaveLength(0);
});

test("clerk webhook user.merged for an unknown deleted_user throws without consuming the marker", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.fetch(
      "/clerk-users-webhook",
      signedInit("msg_merged_unknown", {
        type: "user.merged",
        data: {
          user: { id: "user_survivor" },
          deleted_user: { id: "user_never_synced" },
        },
      }),
    ),
  ).rejects.toThrow();
  expect(await collect(t, "users")).toHaveLength(0);
  expect(await collect(t, "webhookEvents")).toHaveLength(0);
});

test("clerk webhook user.deleted for an unknown id throws so Clerk retries", async () => {
  const t = convexTest(schema, modules);

  // A 200 would end Clerk's delivery, leaving a zombie profile when a
  // late user.created lands; throwing surfaces as 500 and Clerk retries
  // until the user row exists. (convex-test rejects instead of
  // returning a 500 response.)
  await expect(
    t.fetch(
      "/clerk-users-webhook",
      signedInit("msg_deleted_unknown", {
        type: "user.deleted",
        data: { id: "user_never_synced" },
      }),
    ),
  ).rejects.toThrow();
  expect(await collect(t, "users")).toHaveLength(0);
  expect(await collect(t, "webhookEvents")).toHaveLength(0);
});

test("clerk webhook ignores unhandled event types with 200", async () => {
  const t = convexTest(schema, modules);

  const response = await t.fetch(
    "/clerk-users-webhook",
    signedInit("msg_other", {
      type: "session.created",
      data: { id: "sess_1" },
    }),
  );

  expect(response.status).toBe(200);
  expect(await collect(t, "users")).toHaveLength(0);
});
