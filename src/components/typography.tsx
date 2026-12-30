import { cn } from "@heroui/react";
import React from "react";

export function TypographyH1({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return <h1 className={cn("text-xl", className)}>{children}</h1>;
}
export function TypographyH2({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <h2 className={cn("text-foreground text-lg font-semibold", className)}>
      {children}
    </h2>
  );
}

export function TypographyH3({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <h3 className={cn("text-foreground/80 text-base", className)}>
      {children}
    </h3>
  );
}

export function TypographyH4({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <h4 className={cn("text-foreground/80 text-sm", className)}>{children}</h4>
  );
}
