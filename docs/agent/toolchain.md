# Toolchain specifics

On-demand reference. Read before touching `package.json`, `pnpm-workspace.yaml`,
`tsconfig.json`, or `convex.json`. The always-needed commands, `tsconfig` traps,
and verification order live in the root `AGENTS.md`.

- `pnpm-workspace.yaml`'s `allowBuilds` and `publicHoistPattern` are deliberate
  — don't drop entries. The hoist pattern (`*@heroui/*`) hoists the HeroUI v3
  packages (and their transitive `@heroui/*` deps) to the root `node_modules`
  so `tsc` can resolve them; the file is short, read it before editing rather
  than relying on a restated copy here.
- Dual TypeScript compilers: Convex uses `tsgo` (`"typescriptCompiler": "tsgo"`
  in `convex.json`, supplied by `@typescript/native-preview`, which lives in
  `dependencies`, not `devDependencies`) while Next/`tsc` use classic
  `typescript`. This split is Convex codegen/tooling, not a deliberate
  choice — before removing or swapping either, check what the current Convex still
  requires. Same for the two queued exact pins, for an upgrade to latest:
  `@typescript/native-preview` and `postcss`.
  (`react`/`react-dom`/`@types/react-dom` were bumped in Phase 3; the
  `*-in-the-middle` pins were removed — orphaned direct dependencies left
  behind by Sentry's removal, with no dependents.)
- Don't remove dependencies based on a plain import grep: HeroUI/Nivo pull in
  `@react-types/*`, `@nivo/core`, `clsx` etc. as peers/transitives, and
  `convex-helpers` is used via subpaths
  (`/server/customFunctions`, `/react`, `/migrations`). Phase 11 verified
  with `pnpm why` that `immer`, `use-immer`, `autoprefixer`,
  `class-variance-authority`, `tailwindcss-animate`, the direct
  `@radix-ui/*` packages, `tailwind-merge`, and direct `clsx` had no
  importers (or only transitive dependents) and removed them as direct
  deps — `@radix-ui/*` no longer appears in the lockfile at all, not even
  transitively; `@react-stately/utils` and `@react-types/*` are still
  direct deps because they are imported (type-only or otherwise).
