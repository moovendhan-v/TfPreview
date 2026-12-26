"use client";

import { Start } from "@/features/start/start";
import { Workspace } from "@/features/workspace";
import { usePreview } from "@/stores/preview";

export default function Page() {
  const open = usePreview((s) => s.snapshot !== null);
  return open ? <Workspace /> : <Start />;
}
