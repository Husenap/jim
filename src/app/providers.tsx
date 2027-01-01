"use client";

import { ClerkProvider, useAuth } from "@clerk/react";
import { dark } from "@clerk/ui/themes";
import { Toast } from "@heroui/react";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ColorThemeProvider } from "@/components/color-theme-provider";
import { ThemeProvider, useTheme } from "next-themes";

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

  return (
    <div className="h-full min-h-full">
      <Toast.Provider />
      <ClerkProvider
        publishableKey={clerkPublishableKey}
        appearance={{
          theme: resolvedTheme == "dark" ? dark : undefined,
        }}
      >
        <ConvexProviderWithClerk useAuth={useAuth} client={convex}>
          {children}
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
