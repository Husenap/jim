"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

// Mounts the navbar once, as a fixed bar, and reserves its exact height
// with a measured spacer in flow. The previous invisible placeholder
// mounted a second copy of the navbar (duplicate intervals, drawers,
// and queries); measuring instead keeps a single instance. The spacer
// is measured in the effect on mount and kept correct by a
// ResizeObserver for later resizes.
function FixedNavbar({
  navbar,
  variant,
}: {
  navbar: ReactNode;
  variant: "top" | "bottom";
}) {
  const navRef = useRef<HTMLElement | null>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    // Measure immediately rather than waiting for the observer's first
    // async callback, so the spacer reserves the nav height on the
    // first effect flush instead of after a ResizeObserver dispatch
    // (the initial height-0 spacer may still paint once, since passive
    // effects run after paint).
    setHeight(nav.getBoundingClientRect().height);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setHeight(entry.contentRect.height);
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div aria-hidden style={{ height }} />
      {variant === "top" ? (
        <nav
          ref={navRef}
          className="bg-surface-secondary/70 fixed top-0 right-0 left-0 z-50 backdrop-blur-lg"
        >
          <div className="from-surface-secondary flex w-full justify-center bg-linear-to-b to-transparent px-2">
            <div className="w-full max-w-5xl">{navbar}</div>
          </div>
        </nav>
      ) : (
        <nav
          ref={navRef}
          className="bg-surface-secondary/70 fixed right-0 bottom-0 left-0 z-50 w-full rounded-t-xl backdrop-blur-lg"
        >
          <div className="iphone-safe-inset from-surface-secondary flex w-full justify-center bg-linear-to-t to-transparent">
            <div className="w-full max-w-5xl">{navbar}</div>
          </div>
        </nav>
      )}
    </>
  );
}

export default function PageContainer({
  children,
  topNavbar,
  bottomNavbar,
}: {
  children?: ReactNode;
  topNavbar?: ReactNode;
  bottomNavbar?: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col items-center">
      {topNavbar && <FixedNavbar navbar={topNavbar} variant="top" />}

      <main className="flex w-full flex-1 justify-center overflow-x-hidden overscroll-x-none px-2 py-4">
        <div className="flex w-full max-w-5xl flex-col gap-2">{children}</div>
      </main>

      {bottomNavbar && <FixedNavbar navbar={bottomNavbar} variant="bottom" />}
    </div>
  );
}
