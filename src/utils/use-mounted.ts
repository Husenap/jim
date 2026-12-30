import { useSyncExternalStore } from "react";

/**
 * Mounted gate without setting state in an effect: the server snapshot
 * is false, and the client snapshot becomes true after hydration, so
 * values that differ between the server and client clocks (e.g. the
 * live workout duration) are only rendered client-side.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
