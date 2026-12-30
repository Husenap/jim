import { DrawerMenuProvider } from "@/components/drawer-menu/drawer-menu-context";
import { useDrawerMenu } from "@/components/drawer-menu/use-drawer-menu";
import { Drawer } from "@heroui/react";
import type { UseOverlayStateReturn } from "@heroui/react";
import React, { Children } from "react";

export default function DrawerMenu({
  children,
  disclosure,
}: {
  children: React.ReactNode;
  disclosure?: UseOverlayStateReturn;
}) {
  const context = useDrawerMenu(disclosure);
  const childArray = Children.toArray(children);
  const trigger = childArray.length === 2 ? childArray[0] : null;
  const content = childArray[childArray.length - 1];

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
