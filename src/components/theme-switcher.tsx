// app/components/ThemeSwitcher.tsx
"use client";

import { Label, ListBox, Select, Skeleton } from "@heroui/react";
import { Computer, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

export function ThemeSwitcher() {
  // Mounted gate without setting state in an effect: the server snapshot
  // is false (Skeleton, as before), and the client snapshot becomes true
  // after hydration, so the theme value is only read client-side.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const { theme, setTheme } = useTheme();

  if (!mounted) return <Skeleton className="h-10 w-10 rounded-md" />;

  return (
    <Select
      variant="secondary"
      aria-label="Theme"
      value={theme || "light"}
      onChange={(key) => {
        if (typeof key === "string") setTheme(key);
      }}
    >
      <Label>Theme</Label>
      <Select.Trigger>
        <Select.Value className="flex flex-row items-center gap-2 whitespace-nowrap" />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          <ListBox.Item id="light" textValue="Light">
            <Sun className="size-4" /> Light
            <ListBox.ItemIndicator />
          </ListBox.Item>
          <ListBox.Item id="dark" textValue="Dark">
            <Moon className="size-4" /> Dark
            <ListBox.ItemIndicator />
          </ListBox.Item>
          <ListBox.Item id="system" textValue="System">
            <Computer className="size-4" /> System
            <ListBox.ItemIndicator />
          </ListBox.Item>
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
