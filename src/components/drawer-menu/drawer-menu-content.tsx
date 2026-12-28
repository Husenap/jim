import { useDrawerMenuContext } from "@/components/drawer-menu/drawer-menu-context";
import { Menu } from "@heroui/react";
import React from "react";

export default function DrawerMenuContent({
  children,
  ariaLabel,
  disabledKeys,
  closeOnSelect,
}: {
  children: React.ReactNode;
  ariaLabel?: string;
  disabledKeys?: Iterable<string | number>;
  /** Predicate deciding whether selecting an item closes the drawer. Defaults to always closing. */
  closeOnSelect?: (key: string | number | symbol) => boolean;
}) {
  const context = useDrawerMenuContext();
  return (
    <div className="p-4">
      <Menu
        className="iphone-safe-inset"
        aria-label={ariaLabel}
        disabledKeys={disabledKeys}
        onAction={(key) => {
          if ((closeOnSelect ?? (() => true))(key)) {
            context?.disclosure.close();
          }
        }}
      >
        {children}
      </Menu>
    </div>
  );
}
