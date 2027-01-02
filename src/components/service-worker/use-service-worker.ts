import { api } from "@/convex/_generated/api";
import { PushSubscription as PushSubscriptionType } from "@/convex/types";
import { useMutation, useQuery } from "convex/react";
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
  const [browserSubscription, setBrowserSubscription] =
    useState<PushSubscription | null>(null);
  const serverSubscriptions = useQuery(api.pushNotifications.mySubscriptions);
  const subscribeUser = useMutation(api.pushNotifications.subscribe);
  const unsubscribeUser = useMutation(api.pushNotifications.unsubscribe);

  // Reconcile the browser subscription against the server's stored
  // endpoints: a browser subscription the server no longer records
  // (e.g. pruned on a 410, or wiped) must not show as enabled. While
  // the query is pending, fall back to the browser state alone.
  const subscription = useMemo(() => {
    if (!browserSubscription) return null;
    if (serverSubscriptions === undefined) return browserSubscription;
    return serverSubscriptions.some(
      (s) => s?.endpoint === browserSubscription.endpoint,
    )
      ? browserSubscription
      : null;
  }, [browserSubscription, serverSubscriptions]);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    let cancelled = false;
    void (async () => {
      try {
        // Await registration before reading registrations, and check
        // every registration (not just the first) for a subscription.
        await navigator.serviceWorker.register("/sw.js");
        if (cancelled) return;
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) {
          const sub = await registration.pushManager.getSubscription();
          if (sub) {
            if (!cancelled) setBrowserSubscription(sub);
            return;
          }
        }
      } catch {
        // Best-effort initial fetch; the switch re-reads on toggle.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const subscribe = useCallback(async () => {
    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "denied"
    ) {
      throw new Error("Notification permission is denied");
    }
    let sub: PushSubscription;
    try {
      const registration = await navigator.serviceWorker.ready;
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
        ),
      });
    } catch (err) {
      // No browser subscription was created (e.g. permission prompt
      // dismissed); nothing to roll back.
      throw err;
    }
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
    setBrowserSubscription(sub);
  }, [subscribeUser]);

  const unsubscribe = useCallback(async () => {
    if (!browserSubscription) return;
    try {
      await browserSubscription.unsubscribe();
    } catch {
      // Best effort: the server removal below must still run, and a
      // stale browser subscription is pruned on the next push 410.
    }
    await unsubscribeUser({
      subscription: browserSubscription.toJSON() as PushSubscriptionType,
    });
    // Only clear local state once the server has dropped the
    // subscription; if the call above threw, the switch stays on and
    // the caller toasts the failure.
    setBrowserSubscription(null);
  }, [browserSubscription, unsubscribeUser]);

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
