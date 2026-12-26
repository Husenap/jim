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
