"use client";

import { ClerkProvider, useAuth } from "@clerk/react";
import { dark } from "@clerk/ui/themes";
import { Toast } from "@heroui/react";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ColorThemeProvider } from "@/components/color-theme-provider";
import ServiceWorker from "@/components/service-worker/service-worker";
import { ThemeProvider, useTheme } from "next-themes";
import { useEffect } from "react";

// Fail at import time with a named error instead of letting
// `ConvexReactClient` crash cryptically on an `as string` cast of
// `undefined` (#146). Both vars are inlined at build time, so they
// must be set in `.env.local` / the hosting environment — see
// docs/agent/env.md.
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!convexUrl) {
  throw new Error(
    "NEXT_PUBLIC_CONVEX_URL is not set. Set it in .env.local (see docs/agent/env.md).",
  );
}
const clerkPublishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!clerkPublishableKey) {
  throw new Error(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not set. Set it in .env.local (see docs/agent/env.md).",
  );
}

const convex = new ConvexReactClient(convexUrl);

function ThemeWrappedProviders({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();

  // The static `viewport.themeColor` media queries only follow the OS
  // preference; sync the meta tags from the app theme so an explicit
  // light/dark choice (including System resolution) is reflected. The
  // viewport emits one media-qualified tag per entry, and the browser
  // picks the tag matching the OS preference — so update every tag,
  // not just the first, or the app/OS-divergent cases stay wrong.
  useEffect(() => {
    const color = resolvedTheme === "dark" ? "#27272a" : "#f4f4f5";
    const metas = document.querySelectorAll<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (metas.length === 0) {
      const meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.content = color;
      document.head.appendChild(meta);
      return;
    }
    for (const meta of metas) {
      meta.content = color;
    }
  }, [resolvedTheme]);

  return (
    <div className="h-full min-h-full">
      <Toast.Provider />
      <ClerkProvider
        publishableKey={clerkPublishableKey}
        appearance={{
          theme: resolvedTheme === "dark" ? dark : undefined,
        }}
      >
        <ConvexProviderWithClerk useAuth={useAuth} client={convex}>
          {/* App-wide: registers /sw.js on every page (not just
              Settings) and owns the notification switch state, so
              sw.js updates reach all visitors. Must sit inside
              ConvexProviderWithClerk for its mutations/queries. */}
          <ServiceWorker>{children}</ServiceWorker>
        </ConvexProviderWithClerk>
      </ClerkProvider>
    </div>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      scriptProps={{ "data-cfasync": "false" }}
    >
      <ColorThemeProvider>
        <ThemeWrappedProviders>{children}</ThemeWrappedProviders>
      </ColorThemeProvider>
    </ThemeProvider>
  );
}
