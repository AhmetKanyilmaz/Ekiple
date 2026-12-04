"use client";

import { useContext } from "react";
import { DemoModeContext, useDemoStatus } from "@/components/demo/demo-banner";
import DemoUnavailable from "./demo-unavailable";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const enabled = useContext(DemoModeContext);
  const { status } = useDemoStatus(enabled === undefined ? undefined : false);
  return (
    <DemoUnavailable demo={enabled ?? status?.enabled ?? false} retry={reset} />
  );
}
