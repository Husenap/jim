import { DrawerMenuProvider } from "@/components/drawer-menu/drawer-menu-context";
import { useDrawerMenu } from "@/components/drawer-menu/use-drawer-menu";
import { Drawer } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";
import React from "react";

export default function DrawerMenu({
  trigger,
  content,
  disclosure,
}: {
  /** Bottom-sheet trigger (usually `<DrawerMenuTrigger>`). Omit when the
   * drawer is opened externally via a caller-owned `disclosure`. */
  trigger?: React.ReactNode;
  /** Bottom-sheet content (usually `<DrawerMenuContent>`). Required. */
  content: React.ReactNode;
  disclosure?: UseOverlayStateReturn;
}) {
  const context = useDrawerMenu(disclosure);

  return (
    <DrawerMenuProvider value={context}>
      {trigger}
      <Drawer state={context.disclosure}>
        <Drawer.Backdrop>
          <Drawer.Content placement="bottom">
            <Drawer.Dialog className="p-0">{content}</Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
      </Drawer>
    </DrawerMenuProvider>
  );
}
