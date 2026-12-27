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
        const clerkUserId = event.data.id!;
        await ctx.runMutation(internal.users.deleteFromClerk, {
          clerkUserId,
          eventId,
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
