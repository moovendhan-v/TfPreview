import { useCallback, useEffect, useState } from "react";
import { leaveLink } from "@/hooks/use-link";
import { usePreview } from "@/stores/preview";

const MAX = 80 * 1024 * 1024;

/** Opening a file from a picker, by dropping it anywhere, or by pasting its text. */
export function useOpenFile() {
  const open = usePreview((s) => s.open);
  const set = usePreview((s) => s.set);
  const [dragging, setDragging] = useState(false);

  const openFile = useCallback(
    async (file: File) => {
      if (file.size > MAX) return set({ error: "This file is larger than 80 MB.", importing: true });
      try {
        open(await file.text(), file.name);
        leaveLink();
      } catch {
        set({ error: "The file could not be read.", importing: true });
      }
    },
    [open, set],
  );

  useEffect(() => {
    let depth = 0;
    const files = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => {
      if (!files(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (files(e) && --depth <= 0) setDragging(false);
    };
    const over = (e: DragEvent) => files(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      depth = 0;
      setDragging(false);
      const file = e.dataTransfer?.files[0];
      if (!file) return;
      e.preventDefault();
      void openFile(file);
    };
    const paste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      const file = e.clipboardData?.files[0];
      const text = e.clipboardData?.getData("text");
      if (file) void openFile(file);
      else if (text?.trim()) {
        open(text, "Pasted text");
        leaveLink();
      }
    };
    addEventListener("dragenter", enter);
    addEventListener("dragleave", leave);
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    addEventListener("paste", paste);
    return () => {
      removeEventListener("dragenter", enter);
      removeEventListener("dragleave", leave);
      removeEventListener("dragover", over);
      removeEventListener("drop", drop);
      removeEventListener("paste", paste);
    };
  }, [open, openFile]);

  return { openFile, dragging };
}
