/** Whether BackButton should fall back to `fallbackUrl` instead of
 * `router.back()`: only when there is no previous in-app entry. */
export function shouldUseFallback(historyLength: number): boolean {
  return historyLength <= 1;
}
