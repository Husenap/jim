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

/**
 * Returns a new array in which any superset group left with a single
 * member has that member's `superset` cleared (a lone exercise is not a
 * superset). Groups with 2+ members are untouched. The input is not
 * mutated. Shared by the Convex mutations and the frontend optimistic
 * updates so removal cleanup cannot drift between the two.
 */
export function cleanupSupersetAfterRemoval<T extends { superset?: number }>(
  exercises: readonly T[],
): T[] {
  const counts = new Map<number, number>();
  for (const e of exercises) {
    if (e.superset !== undefined) {
      counts.set(e.superset, (counts.get(e.superset) ?? 0) + 1);
    }
  }
  if (![...counts.values()].includes(1)) {
    return [...exercises];
  }
  return exercises.map((e) =>
    e.superset !== undefined && counts.get(e.superset) === 1
      ? { ...e, superset: undefined }
      : e,
  );
}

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
