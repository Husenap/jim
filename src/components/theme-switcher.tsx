// app/components/ThemeSwitcher.tsx
"use client";

import { Select, SelectItem, Skeleton } from "@heroui/react";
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

  if (!mounted)
    return <Skeleton className="rounded-medium h-10 w-10"></Skeleton>;

  return (
    <Select
      label="Theme"
      labelPlacement="outside"
      selectedKeys={[theme || "light"]}
      selectionMode="single"
      fullWidth={false}
      startContent={
        theme == "light" ? <Sun /> : theme == "dark" ? <Moon /> : <Computer />
      }
    >
      <SelectItem
        startContent={<Sun />}
        key="light"
        textValue="Light"
        onPress={() => setTheme("light")}
      >
        Light
      </SelectItem>
      <SelectItem
        startContent={<Moon />}
        key="dark"
        textValue="Dark"
        onPress={() => setTheme("dark")}
      >
        Dark
      </SelectItem>
      <SelectItem
        startContent={<Computer />}
        key="system"
        textValue="System"
        onPress={() => setTheme("system")}
      >
        System
      </SelectItem>
    </Select>
  );
}
