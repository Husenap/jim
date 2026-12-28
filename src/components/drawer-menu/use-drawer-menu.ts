import { useOverlayState } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";

export function useDrawerMenu(customDisclosure?: UseOverlayStateReturn) {
  const internalDisclosure = useOverlayState();
  const disclosure = customDisclosure ?? internalDisclosure;

  return {
    onPress: disclosure.open,
    disclosure,
  };
}
export type UseDrawerMenuReturn = ReturnType<typeof useDrawerMenu>;
