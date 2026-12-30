"use client";

import { Label, ListBox, Select, Skeleton } from "@heroui/react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { colorThemes } from "@/components/color-themes";
import { useColorTheme } from "@/components/color-theme-provider";

export function ColorThemeSwitcher() {
  // Same mounted gate as ThemeSwitcher: the server snapshot is
  // false (Skeleton), and the client snapshot becomes true after
  // hydration, so the stored color theme is only read client-side.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const { colorTheme, setColorTheme } = useColorTheme();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  if (!mounted) return <Skeleton className="h-10 w-10 rounded-md" />;

  return (
    <Select
      variant="secondary"
      aria-label="Color theme"
      value={colorTheme}
      onChange={(key) => {
        if (typeof key === "string") setColorTheme(key);
      }}
    >
      <Label>Color theme</Label>
      <Select.Trigger>
        <Select.Value className="flex flex-row items-center gap-2 whitespace-nowrap" />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {colorThemes.map((theme) => {
            const pair = isDark ? theme.dark : theme.light;
            return (
              <ListBox.Item
                key={theme.id}
                id={theme.id}
                textValue={theme.label}
              >
                <span
                  aria-hidden="true"
                  className="flex shrink-0 items-center gap-1"
                >
                  <span
                    className="size-4 rounded-full border border-black/20"
                    style={{ backgroundColor: pair.accent }}
                  />
                  <span
                    className="size-4 rounded-full border border-black/20"
                    style={{ backgroundColor: pair.secondary }}
                  />
                </span>
                {theme.label}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            );
          })}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
