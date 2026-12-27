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
  return /not authorized/i.test(loadError) ? "unauthorized" : "generic";
}
