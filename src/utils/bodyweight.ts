/** Inline error shown by both bodyweight inputs when a value is given
 * but is not a positive number. */
export const BODYWEIGHT_ERROR_MESSAGE =
  "Enter a positive bodyweight, or leave it empty to clear it.";

/**
 * Parse a bodyweight typed into a form field, shared by the
 * Set Bodyweight modal (live workouts and the Measurements navbar)
 * and the profile edit page so all accept exactly the same values:
 *
 * - empty / whitespace-only → `undefined` (clear the stored value)
 * - a finite number `> 0` → that number
 * - anything else (`0`, negatives, non-numeric, non-finite) → `null`
 *   (invalid; callers surface BODYWEIGHT_ERROR_MESSAGE)
 */
export function parseBodyweightInput(value: string): number | undefined | null {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  // Decimal notation only: Number() would also accept "0x10" and "1e2".
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

/**
 * Keep only the first (earliest) point of each run of consecutive
 * equal bodyweights — one entry per distinct-weight change.
 *
 * The input is expected to be oldest first, so the kept point of a
 * run is its earliest entry. The input array is not mutated.
 *
 * Example: `[2, 2, 3, 3, 3, 3, 4, 4]` becomes `[2, 3, 4]`.
 */
export function firstOfEachBodyweightRun<T>(
  points: readonly T[],
  getBodyweight: (point: T) => number,
): T[] {
  if (points.length === 0) {
    return [];
  }

  const result: T[] = [points[0]!];
  for (const point of points.slice(1)) {
    if (getBodyweight(point) !== getBodyweight(result[result.length - 1]!)) {
      result.push(point);
    }
  }

  return result;
}

/**
 * Collapse consecutive duplicate bodyweights for charting.
 *
 * The first and last points are always kept untouched. Within the
 * interior, only the leftmost (first) point of each run of equal
 * bodyweights is kept; later points in the run are dropped.
 *
 * The input is expected to be in chart order (leftmost first, i.e.
 * oldest first), so "leftmost" is the earliest point of each run.
 * The input array is not mutated.
 *
 * Example: `[2, 2, 3, 3, 3, 3, 4, 4]` becomes `[2, 2, 3, 4, 4]`.
 */
export function dedupeConsecutiveBodyweights<T>(
  points: readonly T[],
  getBodyweight: (point: T) => number,
): T[] {
  if (points.length <= 2) {
    return [...points];
  }

  const first = points[0]!;
  const last = points[points.length - 1]!;

  return [
    first,
    ...firstOfEachBodyweightRun(points.slice(1, -1), getBodyweight),
    last,
  ];
}
