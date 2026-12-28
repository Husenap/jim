const SupersetColors: Array<
  "accent" | "default" | "success" | "warning" | "danger"
> = ["accent", "default", "success", "warning", "danger"];

export default function GetSupersetColor(superset: number) {
  return SupersetColors[superset % SupersetColors.length];
}

/**
 * Static ring classes per superset color. v3 `Avatar` `color` only tints
 * the fallback, so superset membership needs an explicit ring color;
 * dynamic `ring-${color}` classes are not statically scannable.
 */
export const supersetRingClasses: Record<
  (typeof SupersetColors)[number],
  string
> = {
  accent: "ring-accent",
  default: "ring-default",
  success: "ring-success",
  warning: "ring-warning",
  danger: "ring-danger",
};
