import { ChartTheme, darkTheme, lightTheme } from "@/components/charts/theme";
import { useColorTheme } from "@/components/color-theme-provider";
import { OrdinalColorScaleConfigCustomColors } from "@nivo/colors";
import { PartialTheme } from "@nivo/theming";
import { useTheme } from "next-themes";
import { ReactNode, useMemo, useSyncExternalStore } from "react";

export default function ChartWrapper({
  children,
}: {
  children: (
    theme: ChartTheme,
    nivoTheme: PartialTheme,
    colors: OrdinalColorScaleConfigCustomColors,
  ) => ReactNode;
}) {
  const { resolvedTheme } = useTheme();
  const { colorTheme } = useColorTheme();
  const isDark = resolvedTheme === "dark";
  // Server snapshot false (static palette, as before), client
  // snapshot true after hydration — same gate as ThemeSwitcher.
  // Reading the computed tokens during render is safe because a
  // colorTheme change re-renders this component, and the
  // pre-hydration script in layout.tsx already applied the
  // stored theme's attribute before first paint.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  // Memoized on the values that can change the computed tokens:
  // colorTheme re-reads the DOM tokens when the identity changes
  // (the provider sets the attribute before notifying), isDark
  // picks the base palette, mounted gates the server render.
  // First two series colors follow the selected color identity
  // (--accent/--secondary); the rest stay status colors.
  const theme = useMemo(() => {
    const base = isDark ? darkTheme : lightTheme;
    if (!mounted) return base;
    const styles = getComputedStyle(document.documentElement);
    const accent = styles.getPropertyValue("--accent").trim();
    const secondary = styles.getPropertyValue("--secondary").trim();
    if (!accent || !secondary) return base;
    return { ...base, colors: [accent, secondary, ...base.colors.slice(2)] };
  }, [colorTheme, isDark, mounted]);
  return <>{children(theme, theme.nivo, theme.colors)}</>;
}
