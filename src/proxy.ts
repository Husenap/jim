import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// The real auth gate is `await auth.protect()` in each member-area
// page (resource-based checks, per the Clerk migration guide) — not
// pathname matching here. This matcher is only a cheap early
// redirect for signed-in users hitting a public route, so `/` stays
// signed-out-only; it must never be relied on to protect data.
const memberPrefixes = ["/home", "/workout", "/profile", "/user", "/post"];

// Origins allowed to make secure (signed) requests; the Clerk
// instance rejects requests from other origins. The `azp` check
// in @clerk/backend is an exact string match, so preview
// deployments cannot be wildcarded — instead Vercel sets
// `VERCEL_URL` to this deployment's exact hostname, which covers
// previews (and the `*.vercel.app` production URL) per build.
const authorizedParties = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://jim.husseintaher.eu",
  "https://jim-dev.husseintaher.eu",
];
if (process.env.VERCEL_URL) {
  const previewOrigin = `https://${process.env.VERCEL_URL}`;
  if (!authorizedParties.includes(previewOrigin)) {
    authorizedParties.push(previewOrigin);
  }
}

export default clerkMiddleware(
  async (auth, req) => {
    const { pathname } = req.nextUrl;
    const isMemberRoute = memberPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );

    const { userId } = await auth();
    // `/api` and `/trpc` are in the matcher so `clerkMiddleware` sets the
    // auth context, but they are not pages: a signed-in `fetch` to one
    // must get its response, not a 307 redirect to `/profile`.
    const isApiRoute =
      pathname === "/api" ||
      pathname.startsWith("/api/") ||
      pathname === "/trpc" ||
      pathname.startsWith("/trpc/");
    if (userId && !isMemberRoute && !isApiRoute) {
      const url = req.nextUrl.clone();
      url.pathname = "/profile";
      return NextResponse.redirect(url);
    }
  },
  {
    authorizedParties,
  },
);

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|json|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
