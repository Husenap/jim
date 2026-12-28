import { Spinner } from "@heroui/react";

export default function FullscreenSpinner({ label }: { label?: string }) {
  return (
    <div className="flex h-full w-full flex-1 flex-col items-center justify-center gap-2">
      <Spinner color="accent" size="lg" />
      <span>{label ?? "Loading..."}</span>
    </div>
  );
}
