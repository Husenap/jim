# Frontend design skills

On-demand routing for the three design skills installed **globally** for
OpenCode (`~/.agents/skills/`, not vendored in this repo). They are
available in any project, but this file says when to load each one in Jim.
Load a skill by name with the skill tool before starting the work — do not
rely only on its description triggering automatically.

| Situation                                                                                                                                                                             | Load, in order                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New page or feature from scratch (welcome-area page, new member-area route, new `src/components/` feature folder, component family, or a new component in an existing feature folder) | `frontend-design`, then `ui-ux-pro-max`                                                                                                                                    |
| Reshaping the look/aesthetic of an existing page or component                                                                                                                         | `frontend-design`, then `ui-ux-pro-max`                                                                                                                                    |
| Editing, fixing, or polishing existing UI — layout, typography, color, spacing, responsive/touch behavior, animation, navigation, charts, design-system choices                       | `ui-ux-pro-max`                                                                                                                                                            |
| PR review of frontend changes (or a pre-PR review of a frontend diff, before opening the PR)                                                                                          | `web-design-guidelines` — via the `reviewer` subagent after opening the PR (see `.opencode/agents/reviewer.md`), or loaded directly by the parent agent for a pre-PR audit |

`globals.css`/theme: routine fixes use `ui-ux-pro-max` only; a theme
change that reshapes the aesthetic follows the reshaping row above
(`frontend-design` first).

`find-skills` is not part of the frontend flow: use it only when asked to
find or install a skill.

## How each skill applies to Jim

- **`frontend-design`** — aesthetic direction only: palette, typography,
  hero/composition, and avoiding templated AI looks. It guides decisions,
  it does not check code against a standard. For new features/pages, use
  it first to set the direction, then let `ui-ux-pro-max` ground the
  structure and UX rules.
- **`ui-ux-pro-max`** — design intelligence and UX quality. It is the
  second step after `frontend-design` for new pages, features, and
  aesthetic reshaping, and the first (and only) skill for editing,
  fixing, or polishing existing UI. Its data is searchable: run
  `scripts/search.py` from the skill directory
  (`~/.agents/skills/ui-ux-pro-max/`) or, to keep the shell in the
  project, with its quoted absolute path. Use only the Next.js/React/
  Tailwind-relevant results (stacks `nextjs`, `react`, `html-tailwind`);
  it has no HeroUI data — HeroUI conventions come from Jim's `AGENTS.md`
  files. Ignore stack suggestions that do not fit Jim's stack.
- **`web-design-guidelines`** — audit only, no generation and no fixes.
  Read its bundled `references/command.md` and pass the changed frontend
  files (or a pattern); it reports findings in terse `file:line` form.
  Do not fetch the guidelines from the network — the bundled snapshot is
  pinned. In a PR review the reviewer reports findings and the parent
  agent fixes them; in a pre-PR audit the parent loads the skill
  directly and fixes its own findings.

## Guardrails — Jim's rules override the skills

These are non-authoritative highlights only; the subtree `AGENTS.md`
files below are the authority. Skills are guidance, not authority over
`AGENTS.md` — never let a skill override these. A routine
`globals.css`/theme fix uses `ui-ux-pro-max` alone; a theme change
that reshapes the aesthetic follows the reshaping row above
(`frontend-design` first):

- HeroUI v3 is CSS-first: `@import "@heroui/styles"` in
  `src/app/globals.css` — no `heroui.ts`, no `tailwind.config.*`, no
  `@theme` except the single `@theme inline` bridge in `globals.css`
  exposing `--secondary*`, `--completion*`, and `--superset-0..4` as
  color utilities. Tailwind v4
  only. (see `src/app/AGENTS.md`)
- Mobile-first PWA with a locked viewport (`userScalable: false`,
  `maximumScale: 1.0`, `viewportFit: "cover"`), dark mode via the
  `.dark` custom variant and `resolvedTheme`, and the provider order
  in `src/app/providers.tsx`. (see `src/app/AGENTS.md`)
- New member-area routes are server wrappers calling `auth.protect()`
  with client UI in a sibling `page-client.tsx`; feature providers mount
  per-page, never globally. Sole exception: `ColorThemeProvider`, which
  mounts globally in `src/app/providers.tsx` (the theme must be applied
  before first paint).
- Charts go through `ChartWrapper` and `docs/agent/dates-charts.md`;
  data comes from Convex hooks, not `fetch()` or Server Actions.

## If a skill is missing

The skills are machine-local, so a fresh checkout on another machine
will not have them until installed globally (once, not per project).
Install only when explicitly requested — the `-y` flags skip the
interactive confirmations:

```sh
npx -y skills add https://github.com/anthropics/skills --skill frontend-design -g -a opencode -y
npx -y skills add https://github.com/nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max -g -a opencode -y
npx -y skills add https://github.com/vercel-labs/agent-skills --skill web-design-guidelines -g -a opencode -y
```

Do not install project-local copies under `.opencode/skills/` — that
duplicates the global install and drifts out of sync.
