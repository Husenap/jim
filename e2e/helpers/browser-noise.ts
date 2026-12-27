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
 * `console.error`; everything else still reaches the terminal and the
 * `page.on("console")` listeners. (The accessor trick below also
 * stops Next dev forwarding *any* `console.warn`, not just Clerk's —
 * that forwarding is how browser warnings reached the terminal at
 * all, and `docs/agent/playwright.md` documents it.) Real dev runs
 * (`pnpm dev`) are unaffected; this only silences test output.
 *
 * Call `signInAs` (or the unauthenticated spec / setup project) for the
 * always-on dev-key filter, and pass the negative path's error
 * signatures from the step that triggers them. Patterns are merged
 * into a per-context list and persist for the browser context's
 * lifetime (they are not scoped to the step that installed them), so
 * later clean-console assertions in the same context won't see those
 * exact signatures either — an accepted tradeoff for specific
 * signatures only. Re-installing merges patterns into the
 * already-installed filter instead of double-wrapping the console.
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
        __jimNoiseInstalled?: boolean;
      };
      state.__jimNoisePatterns ??= [];
      for (const pattern of patterns) {
        if (!state.__jimNoisePatterns.includes(pattern)) {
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
