import React, { useContext } from "react";

/**
 * React-native replacement for `createContext` from `@heroui/react-utils`
 * (removed in HeroUI v3). Returns `[Provider, useContextHook]`.
 *
 * With `strict: true` (the default for feature contexts), the hook throws
 * when used outside its provider; without it, the hook returns the current
 * value (possibly `undefined`), mirroring the v2 helper.
 */
export function createContext<T>(options: {
  name: string;
  strict: false;
  errorMessage: string;
}): readonly [
  Provider: React.FC<{ value: T; children: React.ReactNode }>,
  useContextHook: () => T | undefined,
];
export function createContext<T>(options: {
  name: string;
  strict?: true;
  errorMessage: string;
}): readonly [
  Provider: React.FC<{ value: T; children: React.ReactNode }>,
  useContextHook: () => T,
];
export function createContext<T>(options: {
  name: string;
  strict?: boolean;
  errorMessage: string;
}) {
  const Context = React.createContext<T | undefined>(undefined);
  Context.displayName = options.name;

  function Provider({
    value,
    children,
  }: {
    value: T;
    children: React.ReactNode;
  }) {
    return <Context.Provider value={value}>{children}</Context.Provider>;
  }

  function useContextHook(): T {
    const value = useContext(Context);
    if (value === undefined && options.strict !== false) {
      throw new Error(options.errorMessage);
    }
    return value as T;
  }

  return [Provider, useContextHook] as const;
}
