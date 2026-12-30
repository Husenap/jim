"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import {
  colorThemes,
  defaultColorTheme,
  isColorTheme,
} from "@/components/color-themes";

const STORAGE_KEY = "jim-color-theme";

// Module-level store, read from localStorage once on the client so
// the post-hydration render already has the stored theme (the
// pre-hydration script in layout.tsx sets the matching
// `data-color-theme` attribute before first paint). The server
// snapshot is always the default, so with a stored non-default
// theme the post-hydration render differs from the SSR HTML.
let currentColorTheme: string = (() => {
  if (typeof window === "undefined") return defaultColorTheme;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && isColorTheme(stored)) return stored;
  } catch {
    // Storage unavailable (private mode): fall back to the default.
  }
  return defaultColorTheme;
})();

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return currentColorTheme;
}

function getServerSnapshot() {
  return defaultColorTheme;
}

function applyColorTheme(id: string) {
  document.documentElement.setAttribute("data-color-theme", id);
}

function setColorTheme(id: string) {
  if (!isColorTheme(id) || id === currentColorTheme) return;
  currentColorTheme = id;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Storage unavailable: the theme still applies for this session.
  }
  applyColorTheme(id);
  listeners.forEach((listener) => listener());
}

type ColorThemeContextValue = {
  colorTheme: string;
  setColorTheme: (id: string) => void;
};

const ColorThemeContext = createContext<ColorThemeContextValue | null>(null);

/**
 * Color identity (accent/secondary/neutrals), independent of the
 * light/dark mode handled by next-themes. The choice is stored in
 * localStorage and applied as `data-color-theme` on <html>, where
 * globals.css defines one token set per theme.
 */
export function ColorThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const colorTheme = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  // Keep the DOM attribute in sync (the pre-hydration script in
  // layout.tsx already set it before first paint).
  useEffect(() => {
    applyColorTheme(colorTheme);
  }, [colorTheme]);

  return (
    <ColorThemeContext.Provider value={{ colorTheme, setColorTheme }}>
      {children}
    </ColorThemeContext.Provider>
  );
}

export function useColorTheme() {
  const context = useContext(ColorThemeContext);
  if (!context) {
    throw new Error("useColorTheme must be used within ColorThemeProvider");
  }
  return context;
}

export { colorThemes };
