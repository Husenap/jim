import type { Page } from "@playwright/test";

/**
 * In-page console filter, installed via `addInitScript` before the first
 * navigation so it runs before any app script on every page load in the
 * context. Next dev forwards browser console messages to the terminal, so
 * known-benign noise would otherwise flood the Playwright output:
 *
 * - Clerk's "loaded with development keys" warning, which is
 *   deterministic whenever the dev instance is used (local and staging
 *   both run `pk_test_` keys; the production remedy is live keys in the
 *   hosting provider's env, not something tests can change). See
 *   `docs/agent/playwright.md`.
 * - Server errors from pinned negative-path tests, where the test
 *   asserts the UI reaction (toast / error page) and the underlying
 *   Convex error + React uncaught-error log is expected, not a bug.
 *
 * Only known signatures (substring matches) are swallowed from
 * `console.error`; everything else still reaches the terminal and
 * the `page.on("console")` listeners. `console.warn` is filtered
 * only for Clerk's dev-key warning — but because the wraps below
 * are accessor properties, Next dev's `patchConsoleMethod` skips
 * `console.warn` entirely, so *all* browser warnings stop being
 * forwarded to the terminal during E2E runs (they are still seen
 * by `page.on("console")` listeners, which read CDP console
 * events). `docs/agent/playwright.md` documents this. Real dev
 * runs (`pnpm dev`) are unaffected; this only silences test
 * output.
 *
 * Call `signInAs` (or the unauthenticated spec / setup project) for the
 * always-on dev-key filter, and pass the negative path's error
 * signatures from the step that triggers them. Patterns are merged
 * into a per-context list and persist for the browser context's
 * lifetime (they are not scoped to the step that installed them), so
 * remove them with `removeConsoleNoisePatterns` before any
 * clean-console assertion that must see them. Re-installing merges
 * patterns into the already-installed filter instead of
 * double-wrapping the console — except a pattern once removed stays
 * removed for the context's lifetime (the removal tombstone blocks
 * re-installing it).
 *
 * The wraps are installed as accessor properties, not plain
 * assignments: Next dev reassigns `console.warn`/`console.error`
 * (its browser-console forwarder) after this script runs. A plain
 * assignment gets overwritten and, worse, the forwarder forwards
 * *before* calling the wrapped original, so a filter behind it
 * cannot suppress anything. The accessor's setter re-captures
 * whatever a later patch assigns, and its descriptor (no `value`)
 * makes Next's `patchConsoleMethod` skip the method entirely —
 * which suppresses forwarding of all warnings, not only filtered
 * ones. Uncaught errors surface through a capture-phase
 * `addEventListener("error")` handler (the mechanism below); the
 * `window.onerror` accessor is belt-and-braces only.
 */
export async function installConsoleNoiseFilter(
  page: Page,
  expectedErrorPatterns: readonly string[] = [],
): Promise<void> {
  await page.addInitScript(
    (patterns: string[]) => {
      const state = window as unknown as {
        __jimNoisePatterns?: string[];
        __jimNoiseRemovedPatterns?: string[];
        __jimNoiseInstalled?: boolean;
      };
      state.__jimNoisePatterns ??= [];
      state.__jimNoiseRemovedPatterns ??= [];
      // A removal that ran before this install on this navigation has
      // already recorded its patterns in the tombstone; never
      // re-push them (Playwright does not define the evaluation order
      // of multiple addInitScripts, so order cannot be relied on).
      state.__jimNoisePatterns = state.__jimNoisePatterns.filter(
        (pattern) => !state.__jimNoiseRemovedPatterns!.includes(pattern),
      );
      for (const pattern of patterns) {
        if (
          !state.__jimNoiseRemovedPatterns.includes(pattern) &&
          !state.__jimNoisePatterns.includes(pattern)
        ) {
          state.__jimNoisePatterns.push(pattern);
        }
      }
      if (state.__jimNoiseInstalled) {
        return;
      }
      state.__jimNoiseInstalled = true;

      const matches = (text: string): boolean =>
        (state.__jimNoisePatterns ?? []).some((pattern) =>
          text.includes(pattern),
        );
      const argText = (args: unknown[]): string =>
        args
          .map((arg) =>
            arg instanceof Error
              ? `${arg.message}\n${arg.stack ?? ""}`
              : String(arg),
          )
          .join(" ");

      // Intercept later reassignments (Next dev's forwarder) via an
      // accessor: the getter always returns our wrapper, the setter
      // only updates the underlying implementation it delegates to.
      const intercept = <T extends (...args: unknown[]) => unknown>(
        target: object,
        key: string,
        shouldSwallow: (args: unknown[]) => boolean,
      ): void => {
        let impl: T = (target as Record<string, T>)[key];
        const baseImpl = impl;
        // Next dev's forwarder captures `console.<method>` (our
        // wrapper, via the getter) as its `originalMethod` when it
        // assigns its own wrapper through the setter. Without this
        // guard the call chain wrapper -> forwarder -> wrapper would
        // recurse forever; on re-entry, go straight to the native
        // method (the forwarder already forwarded this call).
        let active = false;
        const wrapper = ((...args: unknown[]) => {
          if (active) {
            return (baseImpl as (...args: unknown[]) => unknown)(...args);
          }
          active = true;
          try {
            if (shouldSwallow(args)) {
              return undefined;
            }
            return (impl as (...args: unknown[]) => unknown)(...args);
          } finally {
            active = false;
          }
        }) as T;
        Object.defineProperty(target, key, {
          configurable: true,
          enumerable: true,
          get: () => wrapper,
          set: (value: unknown) => {
            if (typeof value === "function") {
              impl = value as T;
            }
          },
        });
      };

      intercept(
        console,
        "warn",
        (args) =>
          typeof args[0] === "string" &&
          args[0].includes("Clerk has been loaded with development keys"),
      );
      intercept(console, "error", (args) => matches(argText(args)));

      // Belt and braces: uncaught exceptions (e.g. the pinned
      // /post/abc123 crash) are handled by the capture-phase
      // addEventListener below; intercept window.onerror too in case
      // a handler is assigned directly.
      type ErrorHandler = (
        message: unknown,
        ...rest: unknown[]
      ) => boolean | void;
      let errorHandler: ErrorHandler | null =
        typeof window.onerror === "function"
          ? (window.onerror as ErrorHandler)
          : null;
      const errorWrapper: ErrorHandler = (...args: unknown[]) => {
        if (matches(argText(args))) {
          return true;
        }
        // Guard against a patch that captured this wrapper as the
        // handler to delegate to.
        return errorHandler && errorHandler !== errorWrapper
          ? (errorHandler as (...a: unknown[]) => boolean | void)(...args)
          : false;
      };
      Object.defineProperty(window, "onerror", {
        configurable: true,
        get: () => errorWrapper,
        set: (value: unknown) => {
          errorHandler =
            typeof value === "function" ? (value as typeof errorHandler) : null;
        },
      });
      // Belt and braces for handlers registered with addEventListener:
      // swallow matching uncaught errors before they reach Next's.
      window.addEventListener(
        "error",
        (event: ErrorEvent) => {
          if (
            matches(
              `${event.message} ${event.filename ?? ""} ${event.error instanceof Error ? (event.error.stack ?? "") : ""}`,
            )
          ) {
            event.stopImmediatePropagation();
            event.preventDefault();
          }
        },
        true,
      );
    },
    [...expectedErrorPatterns],
  );
}

/**
 * Drop previously installed patterns from the filter, recording them
 * in a `__jimNoiseRemovedPatterns` tombstone. Removal is itself an
 * `addInitScript` so it survives navigations (an `evaluate` alone
 * would be reset when the next document re-runs the install script).
 * Playwright 1.66.1 does not define the evaluation order of multiple
 * `addInitScript`s, so this is order-independent: if removal runs
 * first, the install merge consults the tombstone and never re-pushes
 * the patterns; if install runs first, removal filters the live list
 * (and `matches()` re-reads that list on every call). Use before a
 * clean-console assertion that must not be blind to the negative
 * path's signatures.
 */
export async function removeConsoleNoisePatterns(
  page: Page,
  patterns: readonly string[],
): Promise<void> {
  await page.addInitScript(
    (toRemove: string[]) => {
      const state = window as unknown as {
        __jimNoisePatterns?: string[];
        __jimNoiseRemovedPatterns?: string[];
      };
      state.__jimNoiseRemovedPatterns ??= [];
      for (const pattern of toRemove) {
        if (!state.__jimNoiseRemovedPatterns.includes(pattern)) {
          state.__jimNoiseRemovedPatterns.push(pattern);
        }
      }
      if (Array.isArray(state.__jimNoisePatterns)) {
        state.__jimNoisePatterns = state.__jimNoisePatterns.filter(
          (pattern) => !toRemove.includes(pattern),
        );
      }
    },
    [...patterns],
  );
}
