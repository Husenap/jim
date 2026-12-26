# Toolchain specifics

On-demand reference. Read before touching `package.json`, `pnpm-workspace.yaml`,
`tsconfig.json`, or `convex.json`. The always-needed commands, `tsconfig` shape,
and verification order live in the root `AGENTS.md`.

- `pnpm-workspace.yaml` `allowBuilds` (`@clerk/shared`, `@heroui/shared-utils`,
  `@sentry/cli`, `@tailwindcss/oxide`, `esbuild`, `sharp`) and
  `publicHoistPattern` (`*@heroui/*`, needed for `tsc` to resolve
  `@heroui/react-utils`/`@heroui/use-disclosure`) are deliberate — don't drop
  entries.
- Dual TypeScript compilers: Convex uses `tsgo` (`convex.json`
  `"typescriptCompiler": "tsgo"`, supplied by `@typescript/native-preview`, which lives
  in `dependencies`, not `devDependencies`) while Next/`tsc` use classic
  `typescript@^5.7.2`. This split is Convex codegen/tooling, not a deliberate
  choice — before removing or swapping either, check what the current Convex still
  requires. Same for the exact (non-caret) pins, which are ~1 year old and queued
  for an upgrade to latest: `react`/`react-dom`/`@types/react-dom` 19.2.3,
  `@sentry/nextjs` 10.20.0, `@typescript/native-preview`
  7.0.0-dev.20251230.1, `import-in-the-middle` 1.15.0, `require-in-the-middle` 7.5.2,
  `postcss` 8.4.49.
- Don't remove dependencies based on a plain import grep: HeroUI/Nivo pull in
  `@radix-ui/*`, `@react-types/*`, `@nivo/core`, `clsx`, `tailwind-merge` etc. as
  peers/transitives, and `convex-helpers` is used via subpaths
  (`/server/customFunctions`, `/react`, `/migrations`). Zero-import suspects to verify
  with a dependency checker before touching: `immer`, `use-immer`, `autoprefixer`,
  `class-variance-authority`, `tailwindcss-animate`, the direct `@radix-ui/*` packages.
