"use client";

import NextError from "next/error";
import { ThemeProvider } from "next-themes";

export default function GlobalError() {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* `NextError` is the default Next.js error page component. Its type
        definition requires a `statusCode` prop. However, since the App Router
        does not expose status codes for errors, we simply pass 0 to render a
        generic error message. The root layout (and its providers) is not
        rendered for a global error, so the required `<html>`/`<body>` are
        restated here; `ThemeProvider` alone keeps the page following the
        system theme instead of always rendering light. */}
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          scriptProps={{ "data-cfasync": "false" }}
        >
          <NextError statusCode={0} />
        </ThemeProvider>
      </body>
    </html>
  );
}
