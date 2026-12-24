"use client";

import { Button, ButtonVariantProps } from "@heroui/react";
import { Share } from "lucide-react";
import { useSyncExternalStore } from "react";

export default function ShareButton({
  data,
  size,
  className,
}: {
  data: ShareData;
  size?: ButtonVariantProps["size"];
  className?: string;
}) {
  // Detect Web Share support without setting state in an effect. The
  // server snapshot is false (disabled, as before initial mount), and
  // the client snapshot reflects `navigator.share` after hydration.
  const isSupported = useSyncExternalStore(
    () => () => {},
    () => typeof navigator !== "undefined" && navigator.share !== undefined,
    () => false,
  );
  const share = async () => {
    try {
      await navigator.share(data);
    } catch (error) {}
  };

  return (
    <Button
      className={className}
      size={size}
      isIconOnly
      variant="light"
      onPress={share}
      isDisabled={!isSupported}
    >
      <Share />
    </Button>
  );
}
