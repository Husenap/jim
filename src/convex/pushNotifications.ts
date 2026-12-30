import { internalMutation, mutation } from "@/convex/functions";
import { PushSubscription } from "@/convex/types";
import { getCurrentUserOrThrow } from "@/convex/users";
import { v, Validator } from "convex/values";

/** Pure parameter validation for the `v.any()` subscription args, before
 * any DB read. The server POSTs to `endpoint`, so it must be a
 * credential-free `https:` URL (not an arbitrary scheme or userinfo)
 * whose host is not a loopback/private/reserved IP literal, the keys
 * must be unpadded base64url of the real lengths (16-byte auth secrets
 * encode to 22 chars, 65-byte p256dh keys to 87), and `expirationTime`
 * must be `null` or a finite number. No push-service host allowlist:
 * clients register FCM/APNs/WNS/Mozilla endpoints, and a wrong list
 * would break legitimate subscriptions. IP literals are rejected
 * because a direct caller could otherwise point the server's POST at
 * internal addresses; hostnames are left alone (DNS rebinding cannot
 * be detected without resolution). */
function isPrivateIPv4(a: number, b: number, c: number, _d?: number): boolean {
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // link-local
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true;
  if (a === 198 && b >= 18 && b <= 19) return true; // benchmarking 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  return false;
}

function parseIPv6Groups(host: string): number[] | null {
  let body = host;
  const dotted = /^(.*?)(\d+\.\d+\.\d+\.\d+)$/.exec(host);
  if (dotted && dotted[2]) {
    const octets = dotted[2].split(".").map(Number);
    if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
      return null;
    }
    body =
      dotted[1] +
      ((octets[0] << 8) | octets[1]).toString(16) +
      ":" +
      ((octets[2] << 8) | octets[3]).toString(16);
  }
  const parseSide = (side: string): number[] | null => {
    if (side === "") return [];
    const parts = side.split(":");
    if (parts.some((p) => !/^[0-9a-f]{1,4}$/.test(p))) return null;
    return parts.map((p) => parseInt(p, 16));
  };
  const halves = body.split("::");
  if (halves.length > 2) return null;
  if (halves.length === 1) {
    const groups = parseSide(halves[0]);
    return groups && groups.length === 8 ? groups : null;
  }
  const left = parseSide(halves[0]);
  const right = parseSide(halves[1]);
  if (!left || !right || left.length + right.length > 7) return null;
  return [...left, ...Array(8 - left.length - right.length).fill(0), ...right];
}

function isPrivateIpLiteral(hostname: string): boolean {
  // WHATWG URL keeps IPv6 literals bracketed (`[::1]`); strip them.
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const bare = host.replace(/\.+$/, "");
  if (bare === "localhost" || bare.endsWith(".localhost")) return true;
  const ipv4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
  if (ipv4) {
    return isPrivateIPv4(Number(ipv4[1]), Number(ipv4[2]), Number(ipv4[3]));
  }
  if (!host.includes(":")) return false;
  const groups = parseIPv6Groups(host);
  // Fail closed: a colon-bearing hostname that does not parse as IPv6 is
  // malformed (legitimate hostnames never contain ":").
  if (!groups) return true;
  // IPv4-mapped (::ffff:a:b) and IPv4-compatible (::a:b) forms embed an
  // IPv4 address in the last two groups; WHATWG canonicalizes dotted
  // forms (e.g. [::ffff:127.0.0.1]) to hex, so decode either way.
  if (groups.slice(0, 5).every((g) => g === 0)) {
    if (groups[5] === 0xffff || groups[5] === 0) {
      return isPrivateIPv4(
        groups[6] >> 8,
        groups[6] & 0xff,
        groups[7] >> 8,
        groups[7] & 0xff,
      );
    }
  }
  // NAT64 (64:ff9b::/96) embeds the IPv4 address in the last two
  // groups; the local-use 64:ff9b:1::/48 form (RFC 6052 §2.2) splits
  // it across groups 3–5 instead. 6to4 (2002::/16) embeds it in
  // groups 1–2.
  if (groups[0] === 0x64 && groups[1] === 0xff9b) {
    if (groups[2] === 1) {
      return isPrivateIPv4(
        groups[3] >> 8,
        groups[3] & 0xff,
        groups[4] & 0xff,
        groups[5] >> 8,
      );
    }
    return isPrivateIPv4(
      groups[6] >> 8,
      groups[6] & 0xff,
      groups[7] >> 8,
      groups[7] & 0xff,
    );
  }
  if (groups[0] === 0x2002) {
    return isPrivateIPv4(
      groups[1] >> 8,
      groups[1] & 0xff,
      groups[2] >> 8,
      groups[2] & 0xff,
    );
  }
  if (groups.every((g) => g === 0)) return true; // :: (unspecified)
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) {
    return true; // ::1 (loopback)
  }
  if ((groups[0] & 0xfe00) === 0xfe00) return true; // fe00::/9 link-local/reserved
  if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}
function assertSubscriptionShape(
  subscription: unknown,
): asserts subscription is PushSubscription {
  const isBase64url = (value: unknown, expectedLength: number) =>
    typeof value === "string" &&
    value.length === expectedLength &&
    /^[A-Za-z0-9_-]+$/.test(value);
  const keys =
    typeof subscription === "object" && subscription !== null
      ? (subscription as { keys?: unknown }).keys
      : undefined;
  let endpointOk = false;
  if (
    typeof (subscription as { endpoint?: unknown } | null)?.endpoint ===
    "string"
  ) {
    try {
      const url = new URL((subscription as { endpoint: string }).endpoint);
      endpointOk =
        url.protocol === "https:" &&
        url.username === "" &&
        url.password === "" &&
        !isPrivateIpLiteral(url.hostname);
    } catch {
      endpointOk = false;
    }
  }
  const expirationTime =
    typeof subscription === "object" && subscription !== null
      ? (subscription as { expirationTime?: unknown }).expirationTime
      : undefined;
  if (
    typeof subscription !== "object" ||
    subscription === null ||
    !endpointOk ||
    (expirationTime !== undefined &&
      expirationTime !== null &&
      (typeof expirationTime !== "number" ||
        !Number.isFinite(expirationTime))) ||
    typeof keys !== "object" ||
    keys === null ||
    !isBase64url((keys as { auth?: unknown }).auth, 22) ||
    !isBase64url((keys as { p256dh?: unknown }).p256dh, 87)
  ) {
    throw new Error("subscription must have an endpoint and auth/p256dh keys");
  }
}

/** Subscription identity is endpoint + keys. expirationTime is
 * optional null|number and can arrive as undefined vs stored null,
 * so matching on it would silently fail to remove. Endpoint and
 * keys are optional-chained: `removeInvalidSubscription` runs over
 * stored entries that predate `assertSubscriptionShape`, and a
 * missing (or null/undefined) entry or argument must not throw
 * (subscribe/unsubscribe still assert their argument first). */
function isSameSubscription(a: PushSubscription, b: PushSubscription): boolean {
  return (
    a?.endpoint === b?.endpoint &&
    a?.keys?.auth === b?.keys?.auth &&
    a?.keys?.p256dh === b?.keys?.p256dh
  );
}

export const subscribe = mutation({
  args: {
    subscription: v.any() as Validator<PushSubscription>,
  },
  handler: async (ctx, { subscription }) => {
    assertSubscriptionShape(subscription);
    const u = await getCurrentUserOrThrow(ctx);
    const user = await ctx.table("users").getX(u._id);
    user.pushSubscriptions = user.pushSubscriptions.filter(
      (s) => !isSameSubscription(s, subscription),
    );
    user.pushSubscriptions.push(subscription);
    await user.patch(user);
  },
});

export const unsubscribe = mutation({
  args: {
    subscription: v.any() as Validator<PushSubscription>,
  },
  handler: async (ctx, { subscription }) => {
    assertSubscriptionShape(subscription);
    const u = await getCurrentUserOrThrow(ctx);
    const user = await ctx.table("users").getX(u._id);
    user.pushSubscriptions = user.pushSubscriptions.filter(
      (s) => !isSameSubscription(s, subscription),
    );
    await user.patch(user);
  },
});

export const removeInvalidSubscription = internalMutation({
  args: {
    subscription: v.any() as Validator<PushSubscription>,
    userId: v.id("users"),
  },
  handler: async (ctx, { subscription, userId }) => {
    const user = await ctx.table("users").getX(userId);
    user.pushSubscriptions = user.pushSubscriptions.filter(
      (s) => !isSameSubscription(s, subscription),
    );
    await user.patch(user);
  },
});
