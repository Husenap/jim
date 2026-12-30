# Jim — color identity

## Concept

Jim ships **10 selectable color identities**, one per accent hue (blue,
orange, green, yellow, teal, monochrome, pink, purple, red, coffee),
chosen in Settings via `ColorThemeSwitcher`. Identity is independent of
light/dark mode (`next-themes`); `ColorThemeProvider` sets
`data-color-theme` on `<html>` and every theme block in
`src/app/globals.css` defines the full token set for both modes. The
registry (slugs, labels, light/dark accent/secondary) lives in
`src/components/color-themes.ts` and must stay in sync with
`globals.css`.

The default identity is **Chalk to violet**: a blue → violet duotone on
violet-tinted neutrals. Blue (`--accent`) is action: primary buttons,
links, live-workout state, today. Violet (`--secondary`) is identity and
social: sick leave, exercise sliders, "Show More". Neutrals are tinted
into the same hue family instead of HeroUI's near-achromatic grey, so
every surface belongs to the brand rather than reading as stock theme.
Status colors (`success`, `warning`, `danger`) stay HeroUI defaults —
semantic, not brand. The blue → violet gradient is the brand mark: use
it only for brand moments (welcome hero, logo treatment), never for
data or state.

## Tokens (implemented in `src/app/globals.css`)

Each of the 22 blocks (bare `:root`/`.dark` default + 10 themes ×
light/dark) defines the same token set. Values below are the default
theme (chalk to violet); the bare `:root`/`.dark` blocks are byte-identical
to the `ref-chalk-to-violet` blocks, so an unset/invalid attribute
still looks like the default.

| Role                       | Light                                             | Dark                                              | Notes                                                                |
| -------------------------- | ------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| `--accent` (primary)       | `#2563EB`                                         | `#6B9BFF`                                         | Dark is lighter (text on dark bg); foreground flips to ink `#0E0B14` |
| `--secondary` (violet)     | `#7828C8`                                         | `#9353D3`                                         | v2 HeroUI purple, restored as a local token (v3 removed it)          |
| `--background`             | `#F6F6FA`                                         | `#0E0B14`                                         | Violet-tinted chalk / ink                                            |
| `--foreground`             | `#17121F`                                         | `#F3F0FA`                                         | Ink / chalk                                                          |
| `--surface`                | `#FFFFFF`                                         | `#1B1626`                                         | Cards, overlays                                                      |
| `--surface-secondary`      | `#EFEBF6`                                         | `#251E36`                                         | Nav chrome, hovers                                                   |
| `--muted`                  | `#5B556B`                                         | `#A79FB8`                                         | Secondary text, placeholders                                         |
| `--border` / `--separator` | `#DCD6EA` / `#E6E0F0`                             | `#342A4A` / `#2A2240`                             |                                                                      |
| `--default`                | `#E9E4F2`                                         | `#2A2340`                                         | Grey-violet fills (inputs, secondary buttons)                        |
| `--completion`             | `#92D3C3`                                         | `#4ABFA2`                                         | Done set rows / checkbox only; pulled slightly toward each accent    |
| `--superset-0..4`          | `#2563EB` `#7828C8` `#17C963` `#F5A521` `#FF383B` | `#6B9BFF` `#9353D3` `#17C963` `#F7B74F` `#DB3B3D` | Fixed hues in every theme (blue, violet, green, amber, red)          |

Derived tokens: `--accent-hover`/`--accent-soft`/… are derived by
HeroUI from `--accent` (`color-mix` in `@heroui/styles`); the
`--secondary-*` derived tokens (`--secondary-hover`, `--secondary-soft`,
…) are local `color-mix` of `--secondary` in each block. Both re-derive
per theme. Do not hardcode hexes in components — use `accent`,
`secondary`, `surface`, `muted`, `border` utilities/tokens. The
`--secondary`/`--completion`/`--superset-*` tokens are exposed as
`--color-*` utilities via a single `@theme inline` bridge in
`globals.css`.

## Contrast (verified)

All 10 themes were contrast-checked at generation: foreground/muted
on background and both fill pairs (accent/secondary foreground on
their fills) pass WCAG AA. Only secondary-as-body-text can fail for
bright identity colours (e.g. yellow/volt secondaries) — those are
fill-only, never raw `--secondary` body text. The table below is the
default theme only:

| Pair                                   | Ratio     | WCAG |
| -------------------------------------- | --------- | ---- |
| White on accent light `#2563EB`        | 5.17:1    | AA   |
| Accent light on `#F6F6FA`              | 4.79:1    | AA   |
| Ink `#0E0B14` on accent dark `#6B9BFF` | 7.21:1    | AAA  |
| White on secondary light `#7828C8`     | 7.15:1    | AAA  |
| White on secondary dark `#9353D3`      | 4.75:1    | AA   |
| Foreground on background (both modes)  | 17+:1     | AAA  |
| Muted on background (both modes)       | 6.6–7.7:1 | AAA  |

Note: secondary dark on dark background alone is 4.10:1 — secondary
text on dark must use `--secondary-soft-foreground` (soft chip/cell
text), never raw `--secondary` for body text.

## Usage rules

- **Accent only for action/state**: primary CTAs, links, today marker,
  live indicator, focus rings (`--focus` already tracks `--accent`).
- **Secondary only where v2 used `color="secondary"`**: sick-leave
  buttons/calendar, month sick days, create-exercise sliders. Other
  `variant="secondary"` surfaces (inputs, tables, navbars) are
  grey-violet `--default` fills by design — do not recolor them purple.
- **Superset slots use fixed hues, not the theme**: `--superset-0..4`
  (blue, violet, green, amber, red) are defined identically in every
  theme block, so the five rings/bars stay distinct even when a
  theme's accent or secondary is green or yellow.
- **Done set rows use `--completion`, not `--success`**: the band and
  checkbox fill are pulled slightly toward the theme accent so they
  fit warm/purple backgrounds. Superset chips and toasts keep
  HeroUI `--success`.
- **Never convey state by color alone**: pair with icon/text/label
  (superset rings, sick-day fill, status dots).
- **Typography**: Geist (already loaded) — keep. Barlow Condensed was
  considered for display headlines; deferred to avoid churn during
  the v3 regression fix. Revisit only for the welcome hero.

## Stacking note

This branch is stacked on PR #241 (`feature/fix-v3-visual-regressions`),
which already restores `--secondary` and recolours the sick-leave
buttons/calendar. This branch adds the 10-theme picker on top: full
token blocks duplicating every token per theme (including
`--secondary`), `--completion`, and `--superset-0..4`. Merge #241
first, then this branch.
