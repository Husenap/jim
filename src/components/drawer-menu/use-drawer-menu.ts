import { useOverlayState } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";

export function useDrawerMenu(customDisclosure?: UseOverlayStateReturn) {
  // The internal hook is called unconditionally (not conditionally on
  // `customDisclosure`) so hook order is stable across renders; the
  // caller's disclosure, when given, simply overrides it.
  const internalDisclosure = useOverlayState();
  const disclosure = customDisclosure ?? internalDisclosure;

  return {
    onPress: disclosure.open,
    disclosure,
  };
}
export type UseDrawerMenuReturn = ReturnType<typeof useDrawerMenu>;
