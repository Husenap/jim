export type SupersetColor =
  | "superset-0"
  | "superset-1"
  | "superset-2"
  | "superset-3"
  | "superset-4";

/**
 * Fixed superset hues (blue, violet, green, amber, red) as
 * `--superset-0..4` tokens in globals.css — never derived from the
 * theme's --accent/--secondary, so the five stay distinct in every
 * theme (a green accent or yellow secondary used to collide with
 * the fixed status colors).
 */
const SupersetColors: SupersetColor[] = [
  "superset-0",
  "superset-1",
  "superset-2",
  "superset-3",
  "superset-4",
];

export default function GetSupersetColor(superset: number) {
  return SupersetColors[
    ((superset % SupersetColors.length) + SupersetColors.length) %
      SupersetColors.length
  ];
}

/**
 * Static ring classes per superset color. v3 `Avatar` `color` only tints
 * the fallback, so superset membership needs an explicit ring color;
 * dynamic `ring-${color}` classes are not statically scannable.
 */
export const supersetRingClasses: Record<SupersetColor, string> = {
  "superset-0": "ring-superset-0",
  "superset-1": "ring-superset-1",
  "superset-2": "ring-superset-2",
  "superset-3": "ring-superset-3",
  "superset-4": "ring-superset-4",
};
