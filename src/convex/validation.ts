/**
 * Shared pure parameter validation for Convex mutations. These run
 * before any DB read (including the auth lookup).
 */

/** A given bodyweight must be positive and finite; `undefined` clears it. */
export function assertValidBodyweight(bodyweight: number | undefined): void {
  if (
    bodyweight !== undefined &&
    (!Number.isFinite(bodyweight) || bodyweight <= 0)
  ) {
    throw new Error("bodyweight must be a positive finite number");
  }
}
