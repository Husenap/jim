import { internal } from "@/convex/_generated/api";
import { httpAction } from "@/convex/_generated/server";
import type { WebhookEvent } from "@clerk/backend";
import { httpRouter } from "convex/server";
import { Webhook } from "svix";

const http = httpRouter();

http.route({
  path: "/clerk-users-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    let validated: Awaited<ReturnType<typeof validateRequest>>;
    try {
      validated = await validateRequest(request);
    } catch {
      // Any validateRequest throw (e.g. missing webhook secret) is a
      // server-side problem, not a bad request: return 500 so Clerk
      // retries once it is fixed.
      return new Response("Webhook not configured", { status: 500 });
    }
    if (!validated) {
      return new Response("Error occured", { status: 400 });
    }
    const { event, eventId } = validated;
    // Signature-verified does not mean well-shaped: a payload missing
    // the id its handler needs, or with wrong-typed upsert fields, would
    // throw out of the handler (500, Clerk retry loop) instead of being
    // rejected as a bad request. Only the handled types are checked —
    // ignored events must still get a 200.
    const dataId = (event.data as { id?: unknown } | undefined)?.id;
    if (
      (event.type === "user.created" ||
        event.type === "user.updated" ||
        event.type === "user.deleted") &&
      (typeof dataId !== "string" || dataId === "")
    ) {
      return new Response("Error occured", { status: 400 });
    }
    // The upsert validator allows only string | null | absent for these
    // fields; anything else would throw (500) out of `upsertFromClerk`.
    if (event.type === "user.created" || event.type === "user.updated") {
      for (const field of [
        "username",
        "first_name",
        "last_name",
        "image_url",
      ]) {
        const value = (
          event.data as unknown as Record<string, unknown> | undefined
        )?.[field];
        if (
          value !== undefined &&
          value !== null &&
          typeof value !== "string"
        ) {
          return new Response("Error occured", { status: 400 });
        }
      }
    }
    // `user.merged` carries no top-level `data.id`: the surviving user
    // is `data.user` and the removed account is `data.deleted_user`.
    const deletedUserId = (
      event.data as { deleted_user?: { id?: unknown } } | undefined
    )?.deleted_user?.id;
    if (
      event.type === "user.merged" &&
      (typeof deletedUserId !== "string" || deletedUserId === "")
    ) {
      return new Response("Error occured", { status: 400 });
    }
    switch (event.type) {
      case "user.created": // intentional fallthrough
      case "user.updated":
        // Pick only the fields the mutation reads: the strict v.object
        // validator rejects the extra properties Clerk sends (object,
        // email_addresses, has_image, ...).
        const { id, username, first_name, last_name, image_url } = event.data;
        await ctx.runMutation(internal.users.upsertFromClerk, {
          data: { id, username, first_name, last_name, image_url },
          eventId,
        });
        break;

      case "user.deleted": {
        await ctx.runMutation(internal.users.deleteFromClerk, {
          clerkUserId: dataId as string,
          eventId,
          eventType: "user.deleted",
        });
        break;
      }

      case "user.merged": {
        // Purge only the merged-away account; the surviving user is
        // synced by the separate `user.updated` delivery Clerk also
        // sends for a merge. The `user.deleted` delivery for the same
        // removed account is a distinct event that arrives in either
        // order — the delete tombstone in `deleteFromClerk` makes it a
        // no-op instead of a throw.
        await ctx.runMutation(internal.users.deleteFromClerk, {
          clerkUserId: deletedUserId as string,
          eventId,
          eventType: "user.merged",
        });
        break;
      }
      default:
        console.log("Ignored Clerk webhook event", event.type);
    }

    return new Response(null, { status: 200 });
  }),
});

async function validateRequest(
  req: Request,
): Promise<{ event: WebhookEvent; eventId: string } | null> {
  const secret = process.env.CLERK_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("CLERK_WEBHOOK_SECRET is not set");
  }
  const payloadString = await req.text();
  const eventId = req.headers.get("svix-id") ?? "";
  const svixHeaders = {
    "svix-id": eventId,
    "svix-timestamp": req.headers.get("svix-timestamp") ?? "",
    "svix-signature": req.headers.get("svix-signature") ?? "",
  };
  try {
    const wh = new Webhook(secret);
    return {
      event: wh.verify(payloadString, svixHeaders) as unknown as WebhookEvent,
      eventId,
    };
  } catch (error) {
    console.error("Error verifying webhook event", error);
    return null;
  }
}

export default http;
