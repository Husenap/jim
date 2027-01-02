"use client";

import { shouldUseFallback } from "@/utils/back-button";
import { zap } from "@/utils/vibration";
import { Button } from "@heroui/react";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

export default function BackButton({
  onPress,
  fallbackUrl = "/",
}: {
  onPress?: () => void;
  fallbackUrl?: string;
}) {
  const { back, push } = useRouter();

  const backHandler = () => {
    if (shouldUseFallback(window.history.length)) {
      push(fallbackUrl);
    } else {
      back();
    }
  };

  return (
    <Button
      onPress={() => {
        zap();
        (onPress ?? backHandler)();
      }}
      isIconOnly
      aria-label="Go back"
      variant="ghost"
    >
      <ArrowLeft />
    </Button>
  );
}
