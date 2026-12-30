/**
 * Registry of selectable color identities. The palette values here
 * (accent + secondary, light/dark) are the swatch data for the
 * picker; the full token sets live in `src/app/globals.css` under
 * `[data-color-theme="<slug>"]` selectors, generated from the same
 * palette data. Keep the slugs in sync with those selectors.
 * `defaultColorTheme` is the
 * bare `:root`/`.dark` fallback in globals.css.
 */
export type ColorTheme = {
  /** CSS `data-color-theme` value; matches a globals.css selector. */
  id: string;
  label: string;
  light: { accent: string; secondary: string };
  dark: { accent: string; secondary: string };
};

export const defaultColorTheme = "ref-chalk-to-violet";

export const colorThemes: ColorTheme[] = [
  {
    id: "ref-chalk-to-violet",
    label: "Blue",
    light: { accent: "#2563eb", secondary: "#7828c8" },
    dark: { accent: "#6b9bff", secondary: "#9353d3" },
  },
  {
    id: "ref-iron-ember",
    label: "Orange",
    light: { accent: "#c2410c", secondary: "#7c3aed" },
    dark: { accent: "#fb923c", secondary: "#c084fc" },
  },
  {
    id: "volt-iron",
    label: "Green",
    light: { accent: "#14532d", secondary: "#4d7c0f" },
    dark: { accent: "#22c55e", secondary: "#d9ff4a" },
  },
  {
    id: "royal-volt",
    label: "Yellow",
    light: { accent: "#8a6d00", secondary: "#5a189a" },
    dark: { accent: "#ffd60a", secondary: "#c77dff" },
  },
  {
    id: "coastal",
    label: "Teal",
    light: { accent: "#1d6f8a", secondary: "#8c6a2f" },
    dark: { accent: "#7cc4dc", secondary: "#d9b36a" },
  },
  {
    id: "luxe-noir",
    label: "Monochrome",
    light: { accent: "#7c2d12", secondary: "#82681a" },
    dark: { accent: "#f2ede5", secondary: "#e5c66b" },
  },
  {
    id: "berry-glow",
    label: "Pink",
    light: { accent: "#c2185b", secondary: "#7c3aed" },
    dark: { accent: "#f9a8d4", secondary: "#c084fc" },
  },
  {
    id: "dusk",
    label: "Purple",
    light: { accent: "#7e22ce", secondary: "#9a4d0c" },
    dark: { accent: "#e9a0ff", secondary: "#fb923c" },
  },
  {
    id: "crimson-chalk",
    label: "Red",
    light: { accent: "#b91c1c", secondary: "#7f1d1d" },
    dark: { accent: "#f87171", secondary: "#fca5a5" },
  },
  {
    id: "coffee-almond",
    label: "Coffee",
    light: { accent: "#5b3a29", secondary: "#9c6644" },
    dark: { accent: "#d2a172", secondary: "#e8c39a" },
  },
];

export function isColorTheme(id: string): boolean {
  return colorThemes.some((theme) => theme.id === id);
}
