# App Router — agent notes

Loads automatically on the first read or directory listing in `src/app/`. This
file also governs `src/proxy.ts` (directly in `src/`, so it does not trigger
this file — read it before editing `src/proxy.ts`) and the Sentry/`next.config.ts`
setup at the repo root.

## Auth & routing

- `src/proxy.ts` (Next 16 name, not `middleware.ts`): `clerkMiddleware`. Protected:
  `/home`, `/workout`, `/profile`, `/user`, `/post`. No route is explicitly public.
  Sentry tunnel envelope POSTs bypass the proxy before any auth/redirect: the
  handler returns early for `POST` + `content-type: application/x-sentry-envelope`
  (the DSN-hash path is otherwise an unprotected route, so signed-in users would
  get a 307 to `/profile` and the envelope would be lost). The bypass is
  content-type-only by design: the SDK's Vercel rewrite is `/:path*` gated
  only on that header, since the DSN-hash path is arbitrary. The proxy
  check lowercases the header value, but the rewrite matches the exact
  lowercase value (which Sentry sends), so a mixed-case envelope passes
  the proxy yet 404s downstream — the lowercasing is defensive only.
  Signed-in users hitting any unprotected route are redirected to `/profile` (only
  `pathname` is overwritten, so the query string survives), so `/` is effectively
  signed-out-only. A new member-area route must be added to the protected matcher or
  signed-out users can reach it while signed-in users are bounced away. The matcher
  always runs for `/api|trpc`, so a signed-in `fetch` to `/api/*` receives a redirect
  to `/profile`, not JSON; `.json` files are _not_ excluded from the matcher
  (`js(?!on)` lookahead).
- Provider order in `src/app/providers.tsx` — preserve it: `ThemeProvider`
  (next-themes, `attribute="class"`, system, `scriptProps={{ "data-cfasync": "false" }}`)
  → `ThemeWrappedProviders` (calls `useTheme()`, must sit inside `ThemeProvider`;
  passes Clerk `appearance.theme: dark` (from `@clerk/ui/themes`) only when `resolvedTheme == "dark"`,
  loose `==`) → `HeroUIProvider` (`locale="en-GB"`, `className="h-full min-h-full"`)
  → `ToastProvider` (direct child of `HeroUIProvider`, outside auth/Convex) →
  `ClerkProvider` (`@clerk/react`) → `ConvexProviderWithClerk` (Clerk
  `useAuth`). The `ConvexReactClient` is a module-level singleton built from
  `NEXT_PUBLIC_CONVEX_URL as string` with no fallback — a missing env var crashes at
  import time. No `SignedIn`/`SignedOut` components anywhere — gating is in `proxy.ts`.
- Clerk SDK split: client uses `@clerk/react` (Core 3; the old
  `@clerk/clerk-react` is deprecated); server uses `@clerk/nextjs/server`
  (`proxy.ts`, `utils/auth.ts`); the settings page uses `@clerk/nextjs`
  (`useClerk`/`UserProfile`); `@clerk/backend` is type-only in Convex and used
  by the Playwright tooling; `@clerk/ui/themes` provides the dark `theme` in
  `providers.tsx`.
  The Convex auth config has a single provider with `applicationID: "convex"` and
  `domain` from `process.env.CLERK_JWT_ISSUER_DOMAIN` with no fallback.
- Dynamic routes use the Next 16 pattern: `params: Promise<{ …: Id<"…"> }>` +
  `use(params)`. Note `user/[username]` types `username` as `Id<"users">` despite
  it being a username string — hrefs always use the username string, mutations/queries
  key by `_id`.
- Only true server files: `src/app/layout.tsx` (the only file with
  `metadata`/`viewport`), `(welcome-area)/page.tsx`, `manifest.ts`, `heroui.ts`.
  No `loading.tsx`/`error.tsx`/`not-found.tsx` exist. One stray `"use server"` sits on
  `profile/page.tsx` (async, no `await`, no server actions) — treat it as a server
  shell; don't add hooks there. Absence of `"use client"` does **not** mean server
  component; ~50 subcomponents inherit client-ness from a parent page.

## Theme, styling & PWA shell

- Tailwind v4 via `@tailwindcss/postcss` (no `tailwind.config.*`, no `@theme`);
  `src/app/globals.css` imports `tailwindcss`, the typography plugin, and the HeroUI
  plugin (`src/app/heroui.ts` = `heroui()`), with `@custom-variant dark (&:is(.dark *))`.
  Custom utilities: `my-prose`, `iphone-safe-inset` (bottom inset only), and
  `under-construction` (diagonal orange overlay, `z-index: 49` — deliberately just
  below the fixed `z-50` navbar). `cn()` comes only from `@heroui/react` and is used
  sparingly (~12 sites); most `className`s are plain strings. Dynamic class strings
  like `` `bg-${GetSupersetColor(...)}` `` are not statically scannable by Tailwind.
- Theme: `next-themes` with `attribute="class"`, `defaultTheme="system"`,
  `enableSystem`. The static `viewport.themeColor` media queries do not follow the
  app theme. `ThemeSwitcher` gates on a `mounted` flag (Skeleton until mount) and
  changes theme only via `SelectItem onPress` — no `onSelectionChange`.
  `TypographyH3` uses `text-md`, which is not a Tailwind default font-size.
  Clerk checks `resolvedTheme == "dark"` (loose) while `ChartWrapper` uses strict
  `===` — switching either to raw `theme` breaks System mode; `suppressHydrationWarning`
  sits only on `<html>`; `ChartWrapper` has no mounted gate, so dark loads flash
  the light palette until `resolvedTheme` resolves. `attribute="class"` is
  load-bearing for the `.dark` custom variant and HeroUI tokens.
- Mobile-first PWA: root `viewport` is locked (`userScalable: false`,
  `maximumScale: 1.0`, `viewportFit: "cover"`), `metadataBase` switches on
  `process.env.VERCEL` (not a production check) else `localhost:3000`, and
  `manifest.ts` is `display: "standalone"` with no
  `theme_color`/`scope`. Icons are duplicated: `src/app/icon3.png` ≡
  `public/icon-192x192.png`, `src/app/icon4.png` ≡ `public/icon-512x512.png`,
  `opengraph-image.png` ≡ `twitter-image.png` (regenerate both copies);
  `public/exercise-icon.webp` is orphaned. `public/sw.js` is push-only (no fetch
  caching/offline, no `install`/`activate`/`skipWaiting`), registered only on the
  settings page (`use-service-worker.ts`), with `/sw.js` served `no-cache` in
  `next.config.ts` — don't regenerate it. Its push handler calls `event.data.json()`
  unguarded and its click handler dereferences `event.notification.data`
  unconditionally (`data.path ?? "/"`).
- `global-error.tsx` reports via `Sentry.captureException` only
  inside a `useEffect`, and renders a bare `<html><body>` with no providers or theme.

## Sentry

- `instrumentation.ts` registers server/edge configs + `onRequestError`;
  client config is `instrumentation-client.ts` (Replay with `maskAllText: false` /
  `blockAllMedia: false`, session sample 0.1, on-error sample 1.0,
  `tracesSampleRate: 1` everywhere, no `environment`/`release` anywhere). The DSN is
  hardcoded (public, not a secret) in all three configs — rotating it takes three
  edits. `next.config.ts` wraps with `withSentryConfig` (`widenClientFileUpload`,
  sourcemaps deleted after upload, `silent: !process.env.CI`). Tunneling uses the
  v11 API: `tunnel: true` in the client init + `serveTunnelIntegration()` in the
  server and edge inits (no `tunnelRoute`, which is deprecated and removed in v12);
  `src/app/sentry-tunnel/route.ts` is our own tunnel route (explicit
  `allowedDsns`, so it does not depend on `getClient()` state in the isolated
  Vercel function, unlike the generated handler) and `withSentryConfig` adds
  the envelope rewrite to it on Vercel builds. Builds need `SENTRY_AUTH_TOKEN`
  from gitignored `.env.sentry-build-plugin` — never
  commit it. The `sentry mcp` server (project `opencode.jsonc`) can look
  up errors on the `jim` project — see `docs/agent/playwright.md`
  ("Sentry MCP (failure diagnosis)").
