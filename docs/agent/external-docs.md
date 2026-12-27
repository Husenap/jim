# External documentation (llms.txt)

On-demand reference. Fetch these before writing code against a library; prefer the
installed version's docs over the latest. (`.continue/` was removed — this replaces
its `architecture.md` link list.)

Checked 2026-12-24; version ranges re-verified against `package.json` on
2026-12-27.

- Next.js 16: `https://nextjs.org/llms.txt` — versioned docs live under
  `/docs/{version}/…`; use the installed major, not the latest.
- Convex `1.52.0`: `https://www.convex.dev/llms.txt` (coding guidelines) and
  `https://docs.convex.dev/llms.txt` (index linking Markdown twins). Its guidance
  recommends `returns:` validators — this repo deliberately omits them (see
  `src/convex/AGENTS.md`); don't copy that pattern blindly.
- HeroUI: installed `@heroui/react ^2.8.5` is **v2**. The v2 site
  (`https://v2.heroui.com/`) has **no** `llms.txt` (404). The `llms.txt` at
  `https://heroui.com/llms.txt` and `https://heroui.com/react/llms.txt` (plus
  `llms-full.txt` variants) are **v3 only** — a breaking rewrite. Do not use them
  for current code; use the v2 docs site directly. Use the v3 `llms.txt` (its
  `/migration` index) only when upgrading. Upgrade resources (v3):
  `https://heroui.com/en/docs/react/getting-started/llms-txt` and
  `https://heroui.com/en/docs/react/getting-started/agent-skills` (agent skill
  install, incl. `.opencode/skills/`).
- Convex Ents `0.21.0`: **no `llms.txt`** (`labs.convex.dev/convex-ents/llms.txt`
  and the labs root both 404; no repo-root copy either). Use
  `https://labs.convex.dev/convex-ents` directly; its pages are the MDX sources in
  `get-convex/convex-ents` (`docs/pages/`).
- Tailwind CSS `^4.1.14`: **no official `llms.txt`** (`tailwindcss.com/llms.txt`
  404; maintainers declined to add one). Use `https://tailwindcss.com/docs`
  directly; third-party `llms.txt` gists/MCPs may be stale.
- Re-check for a new `llms.txt` on a major version bump or if a 404 above is
  surprising.
