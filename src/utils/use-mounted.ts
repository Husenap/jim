import { useSyncExternalStore } from "react";

/**
 * Mounted gate without setting state in an effect: the server snapshot
 * is false, and the client snapshot becomes true after hydration, so
 * theme-dependent values are only read client-side.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
