"use client";

import { ClerkProvider, useAuth } from "@clerk/react";
import { dark } from "@clerk/ui/themes";
import { Toast } from "@heroui/react";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { ColorThemeProvider } from "@/components/color-theme-provider";
import { ThemeProvider, useTheme } from "next-themes";

const convex = new ConvexReactClient(
  process.env.NEXT_PUBLIC_CONVEX_URL as string,
);

function ThemeWrappedProviders({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();

  return (
    <div className="h-full min-h-full">
      <Toast.Provider />
      <ClerkProvider
        publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as string}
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
