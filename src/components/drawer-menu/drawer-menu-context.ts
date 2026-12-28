import { createContext } from "@/components/create-context";

import { UseDrawerMenuReturn } from "./use-drawer-menu";

export const [DrawerMenuProvider, useDrawerMenuContext] =
  createContext<UseDrawerMenuReturn>({
    name: "DrawerMenuContext",
    strict: false,
    errorMessage:
      "useDrawerMenuContext: `context` is undefined. Seems you forgot to wrap all drawer-menu components within `<DrawerMenu />`",
  });
