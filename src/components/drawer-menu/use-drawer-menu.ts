import { useDisclosure } from "@heroui/react";
import type { UseDisclosureReturn } from "@heroui/use-disclosure";

export function useDrawerMenu(customDisclosure?: UseDisclosureReturn) {
  const internalDisclosure = useDisclosure();
  const disclosure = customDisclosure ?? internalDisclosure;

  return {
    onPress: disclosure.onOpen,
    disclosure,
  };
}
export type UseDrawerMenuReturn = ReturnType<typeof useDrawerMenu>;
