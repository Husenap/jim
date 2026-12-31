import { api } from "@/convex/_generated/api";
import { PushSubscription as PushSubscriptionType } from "@/convex/types";
import { useMutation } from "convex/react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function useServiceWorker() {
  // Feature-detect during render via useSyncExternalStore: the server
  // snapshot is false (matching the previous initial state, so hydration
  // is unaffected) and the client snapshot reflects the real environment,
  // without setting state synchronously in an effect.
  const isSupported = useSyncExternalStore(
    () => () => {},
    () =>
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window,
    () => false,
  );
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null,
  );
  const subscribeUser = useMutation(api.pushNotifications.subscribe);
  const unsubscribeUser = useMutation(api.pushNotifications.unsubscribe);

  useEffect(() => {
    if ("serviceWorker" in navigator && "PushManager" in window) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
      // Fetch the current subscription asynchronously, after `register()`
      // is invoked (as before). Keeping the awaited fetch in an async
      // IIFE here avoids the setSubscription call being treated as a
      // synchronous setState in the effect.
      void (async () => {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            const sub = await reg.pushManager.getSubscription();
            setSubscription(sub);
          }
        } catch {
          // Best-effort initial fetch; the switch re-reads on toggle.
        }
      })();
    }
  }, []);

  const subscribe = useCallback(async () => {
    const registration = await navigator.serviceWorker.ready;
    const sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      ),
    });
    try {
      await subscribeUser({
        subscription: sub.toJSON() as PushSubscriptionType,
      });
    } catch (err) {
      // The browser subscription exists but the server never recorded
      // it; drop the browser side too so both stay consistent.
      await sub.unsubscribe().catch(() => {});
      throw err;
    }
    setSubscription(sub);
  }, [setSubscription, subscribeUser]);

  const unsubscribe = useCallback(async () => {
    if (!subscription) return;
    try {
      await subscription.unsubscribe();
    } catch {
      // Best effort: the server removal below must still run, and a
      // stale browser subscription is pruned on the next push 410.
    }
    await unsubscribeUser({
      subscription: subscription.toJSON() as PushSubscriptionType,
    });
    // Only clear local state once the server has dropped the
    // subscription; if the call above threw, the switch stays on and
    // the caller toasts the failure.
    setSubscription(null);
  }, [subscription, setSubscription, unsubscribeUser]);

  const context = useMemo(
    () => ({
      isSupported,
      subscription,
      subscribe,
      unsubscribe,
    }),
    [isSupported, subscription, subscribe, unsubscribe],
  );

  return context;
}

export type UseServiceWorkerReturn = ReturnType<typeof useServiceWorker>;
