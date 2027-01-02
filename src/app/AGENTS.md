# App Router — agent notes

Loads automatically on the first read or directory listing in `src/app/`. This
file also governs `src/proxy.ts` (directly in `src/`, so it does not trigger
this file — read it before editing `src/proxy.ts`) and `next.config.ts` at the
repo root.

## Auth & routing

- Auth is resource-based (no `createRouteMatcher`): every member-area page is a
  server wrapper that calls `await auth.protect()` (`@clerk/nextjs/server`) and
  renders the client UI from a sibling `page-client.tsx` (exception:
  `profile/page.tsx`, which renders client children directly). No route is
  explicitly public. A new member-area route must be a server wrapper with
  `auth.protect()` (client UI in `page-client.tsx`) or signed-out users can
  reach it.
  `src/proxy.ts` (Next 16 name, not `middleware.ts`) only runs `clerkMiddleware`
  for `authorizedParties` and a cheap early redirect: signed-in users hitting a
  non-member route are redirected to `/profile` (only `pathname` is overwritten,
  so the query string survives), so `/` is effectively signed-out-only. The
  matcher always runs for `/api|trpc` (only `clerkMiddleware` context
  there — no signed-in redirect, so a signed-in `fetch` to `/api/*` or
  `/trpc/*` is not 307-redirected to `/profile`), and `.json` files are
  excluded from the matcher (`json` alternative before `js(?!on)`).
- Provider order in `src/app/providers.tsx` — preserve it: `ThemeProvider`
  (next-themes, `attribute="class"`, system, `scriptProps={{ "data-cfasync": "false" }}`)
  → `ColorThemeProvider` (identity picker; sets `data-color-theme` on `<html>`,
  independent of light/dark) → `ThemeWrappedProviders` (calls `useTheme()`, must sit inside `ThemeProvider`;
  passes Clerk `appearance.theme: dark` (from `@clerk/ui/themes`) only when `resolvedTheme === "dark"`,
  and syncs every media-qualified `theme-color` meta tag from `resolvedTheme` in an effect) → a plain `h-full min-h-full` div (no `HeroUIProvider` in v3;
  `Toast.Provider` is its first child, outside auth/Convex) →
  `ClerkProvider` (`@clerk/react`) → `ConvexProviderWithClerk` (Clerk
  `useAuth`) → `ServiceWorker` (app-wide `/sw.js` registration and
  notification state; inside the Convex provider for its hooks). The `ConvexReactClient` is a module-level singleton built after
  import-time checks that throw named errors for a missing
  `NEXT_PUBLIC_CONVEX_URL` or `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (see
  `docs/agent/env.md`). No `SignedIn`/`SignedOut` components anywhere — gating is
  `auth.protect()` in each member-area page wrapper.
- Clerk SDK split: client uses `@clerk/react` (Core 3; the old
  `@clerk/clerk-react` is deprecated); server uses `@clerk/nextjs/server`
  (`proxy.ts`, `utils/auth.ts`); the settings page uses `@clerk/nextjs`
  (`useClerk`/`UserProfile`); `@clerk/backend` is type-only in Convex and used
  by the Playwright tooling; `@clerk/ui/themes` provides the dark `theme` in
  `providers.tsx`.
  The Convex auth config has a single provider with `applicationID: "convex"` and
  `domain` from `process.env.CLERK_JWT_ISSUER_DOMAIN`, throwing a named error at
  deployment time when it is unset.
- Dynamic routes use the Next 16 pattern: `params: Promise<{ …: Id<"…"> }>` +
  `use(params)`. Note `user/[username]` types `username` as `Id<"users">` despite
  it being a username string — hrefs always use the username string, mutations/queries
  key by `_id`.
- Server files: `src/app/layout.tsx` (the only file with
  `metadata`/`viewport`), `(welcome-area)/page.tsx`, `manifest.ts`
  (no `heroui.ts` — v3 is CSS-first via `@import "@heroui/styles"` in
  `globals.css`), and every member-area `page.tsx` (server wrapper calling `auth.protect()`;
  its client UI lives in the sibling `page-client.tsx`, except
  `profile/page.tsx`, which renders client children directly).
  No `loading.tsx`/`error.tsx`/`not-found.tsx` exist. Absence of `"use client"`
  does **not** mean server component; ~10 subcomponents in `src/app` inherit
  client-ness from a parent `page-client.tsx` (the other directive-less files
  are server `page.tsx` wrappers, `layout.tsx`, and the welcome page).

## Theme, styling & PWA shell

- Tailwind v4 via `@tailwindcss/postcss` (no `tailwind.config.*`, no `@theme`,
  except one `@theme inline` bridge in `globals.css` mapping the runtime
  `--secondary`/`--completion`/`--superset-*` tokens to `--color-*` utilities —
  do not remove it or `bg-secondary`/`ring-secondary` silently stop generating);
  `src/app/globals.css` imports `tailwindcss` and `@heroui/styles`, plus the
  typography plugin, with `@custom-variant dark (&:is(.dark *))`.
  Custom utilities: `my-prose`, `iphone-safe-inset` (bottom inset only), and
  `under-construction` (diagonal orange overlay, `z-index: 49` — deliberately just
  below the fixed `z-50` navbar). `cn()` comes only from `@heroui/react` and is used
  in ~26 sites; most `className`s are plain strings. Superset ring colors use the
  static `supersetRingClasses` map in `src/utils/workout/superset.ts` — no dynamic
  `` `bg-${…}` ``/`` `ring-${…}` `` class strings remain, as Tailwind cannot scan
  those.

- Theme: `next-themes` with `attribute="class"`, `defaultTheme="system"`,
  `enableSystem`. The static `viewport.themeColor` media queries only follow
  the OS preference; `ThemeWrappedProviders` syncs every media-qualified
  `theme-color` meta tag from `resolvedTheme` client-side so an explicit
  app-theme choice is reflected. `ThemeSwitcher` gates on a `mounted` flag (Skeleton until mount) and
  changes theme only via the `Select` `value`/`onChange` handler (items
  carry no `onAction`; `onChange` is the correct prop on the installed
  HeroUI/RAC `Select`). `TypographyH3` uses `text-base`.
  Clerk and `ChartWrapper` both check `resolvedTheme === "dark"` (strict) —
  switching either to raw `theme` breaks System mode; `suppressHydrationWarning`
  sits only on `<html>`; `ChartWrapper` gates on a mounted flag and, after hydration,
  reads computed `--accent`/`--secondary` so charts follow the
  selected color identity. `attribute="class"` is
  load-bearing for the `.dark` custom variant and HeroUI tokens.
- Mobile-first PWA: root `viewport` uses `viewportFit: "cover"` (pinch zoom
  left enabled), `metadataBase` switches on
  `process.env.VERCEL` (not a production check) else `localhost:3000`, and
  `manifest.ts` is `display: "standalone"` with `scope: "/"` and a single
  static `theme_color: "#f4f4f5"` (the light value; the client meta sync
  above handles dark). Icons are duplicated: `src/app/icon3.png` ≡
  `public/icon-192x192.png`, `src/app/icon4.png` ≡ `public/icon-512x512.png`,
  `opengraph-image.png` ≡ `twitter-image.png` (regenerate both copies);
  `public/exercise-icon.webp` is orphaned. `public/sw.js` is push-only (no fetch
  caching/offline, no `install`/`activate`/`skipWaiting`), registered app-wide by
  `ServiceWorker` in `providers.tsx` (`use-service-worker.ts` awaits
  `register()`, scans `getRegistrations()`, pre-checks `Notification.permission`,
  and reconciles the browser subscription against `pushNotifications.mySubscriptions`),
  with `/sw.js` served `no-cache` in
  `next.config.ts` — don't regenerate it. Its push handler guards
  `event.data.json()` (try/catch) and requires an object payload with a
  string `title`; its click handler accepts only single-slash
  root-relative `data.path` values, falling back to `/`.
- `global-error.tsx` restates the required `<html lang="en"><body>` (the root
  layout is not rendered for a global error) with `suppressHydrationWarning`
  on `<html>` (the `ThemeProvider` script mutates the class, as in the root
  layout) and wraps `NextError` in a bare `ThemeProvider` (`attribute="class"`,
  system) so it follows the system theme; no other providers.

## Design skills

- Creating a new page or reshaping one: load `frontend-design` first
  (aesthetic direction), then `ui-ux-pro-max` (structure/UX). Existing
  page fixes and routine `globals.css`/theme/styling changes:
  `ui-ux-pro-max` only — but a theme change that reshapes the
  aesthetic follows the reshaping rule above (`frontend-design`
  first). See `docs/agent/frontend-skills.md` — Jim's rules above
  override both skills.
