import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// The real auth gate is `await auth.protect()` in each member-area
// page (resource-based checks, per the Clerk migration guide) — not
// pathname matching here. This matcher is only a cheap early
// redirect for signed-in users hitting a public route, so `/` stays
// signed-out-only; it must never be relied on to protect data.
const memberPrefixes = ["/home", "/workout", "/profile", "/user", "/post"];

export default clerkMiddleware(
  async (auth, req) => {
    const { pathname } = req.nextUrl;
    const isMemberRoute = memberPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );

    const { userId } = await auth();
    if (userId && !isMemberRoute) {
      const url = req.nextUrl.clone();
      url.pathname = "/profile";
      return NextResponse.redirect(url);
    }
  },
  {
    // Origins allowed to make secure (signed) requests; the Clerk
    // instance rejects requests from other origins.
    authorizedParties: [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "https://jim.husseintaher.eu",
      "https://jim-dev.husseintaher.eu",
    ],
  },
);

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
