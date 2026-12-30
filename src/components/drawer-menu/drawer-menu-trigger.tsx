import { useDrawerMenuContext } from "@/components/drawer-menu/drawer-menu-context";
import React, { Children, cloneElement, useMemo } from "react";

export default function DrawerMenuTrigger({
  children,
}: {
  children: React.ReactNode;
}) {
  const child = useMemo<React.ReactElement<{ onPress?: () => void }>>(() => {
    if (typeof children === "string") return <p>{children}</p>;
    return Children.only(children) as React.ReactElement<{
      onPress?: () => void;
    }>;
  }, [children]);

  // The drawer-menu context is non-strict, so its hook may return
  // undefined outside a <DrawerMenu>; guard instead of destructuring.
  const onPress = useDrawerMenuContext()?.onPress;

  return cloneElement(child, {
    ...child.props,
    onPress,
  });
}
