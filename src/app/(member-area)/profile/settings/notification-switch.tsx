"use client";

import { useServiceWorkerContext } from "@/components/service-worker/service-worker-context";
import { Switch, toast } from "@heroui/react";
import { useState } from "react";

export default function NotificationSwitch() {
  const { isSupported, subscription, subscribe, unsubscribe } =
    useServiceWorkerContext();

  const [isPending, setIsPending] = useState(false);

  const subscriptionHandler = async (enabled: boolean) => {
    try {
      if (enabled) {
        setIsPending(true);
        await subscribe();
      } else {
        setIsPending(true);
        await unsubscribe();
      }
    } catch {
      toast.danger("Failed to update notification settings");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      <Switch
        size="lg"
        isDisabled={isSupported !== true || isPending}
        isSelected={subscription !== null}
        onChange={subscriptionHandler}
      >
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          {subscription !== null ? "Disable" : "Enable"} Notifications
          {isPending && <>…</>}
        </Switch.Content>
      </Switch>
    </>
  );
}
