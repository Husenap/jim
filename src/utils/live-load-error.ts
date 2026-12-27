/**
 * The exact message `activeWorkouts.ts` throws when the owner-or-follower
 * gate (#110) rejects a live read. The live page classifies its
 * `loadError` by this constant, so rewording the server message cannot
 * silently downgrade the access-denied modal to the generic one.
 */
export const NOT_AUTHORIZED_MESSAGE = "Not authorized to view this workout";

/**
 * Classify a live-workout `loadError` for the `live.tsx` modal: only the
 * owner-or-follower gate (#110) is an access problem; every other failure
 * is a generic load error. Pure so the discrimination is unit-testable
 * without rendering the modal.
 */
export type LiveLoadErrorKind = "unauthorized" | "generic";

export function classifyLiveLoadError(
  loadError: string | null | undefined,
): LiveLoadErrorKind | null {
  if (!loadError) return null;
  return loadError.toLowerCase().includes(NOT_AUTHORIZED_MESSAGE.toLowerCase())
    ? "unauthorized"
    : "generic";
}
