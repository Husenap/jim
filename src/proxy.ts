import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isProtectedRoute = createRouteMatcher([
  "/home(.*)",
  "/workout(.*)",
  "/profile(.*)",
  "/user(.*)",
  "/post(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  // Sentry tunnel envelope POSTs must reach the generated /sentry-tunnel
  // rewrite untouched: the DSN-hash path is unprotected, so signed-in
  // users would otherwise get a 307 to /profile and the envelope lost.
  if (
    req.method === "POST" &&
    req.headers.get("content-type")?.startsWith("application/x-sentry-envelope")
  ) {
    return;
  }

  if (isProtectedRoute(req)) await auth.protect();

  const { userId } = await auth();
  if (userId && !isProtectedRoute(req)) {
    const url = req.nextUrl.clone();
    url.pathname = "/profile";
    return NextResponse.redirect(url);
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
