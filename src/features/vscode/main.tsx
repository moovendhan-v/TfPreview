import { useTheme } from "next-themes";
import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Providers } from "@/app/providers";
import { Workspace } from "@/features/workspace";
import { editor } from "@/lib/editor";
import { saveWith } from "@/lib/export";
import { usePreview } from "@/stores/preview";
import type { FromPanel, ToPanel } from "./protocol";

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };
const vscode = acquireVsCodeApi();
const tell = (message: FromPanel) => vscode.postMessage(message);

editor.goToCode = (address) => tell({ type: "code", address });
saveWith((name, blob) => {
  const reader = new FileReader();
  reader.onload = () => tell({ type: "save", name, data: (reader.result as string).split(",")[1] });
  reader.readAsDataURL(blob);
});

const isDark = () => /vscode-(dark|high-contrast)(?!-light)/.test(document.body.className);

function Panel() {
  const { setTheme } = useTheme();
  // In the colours of the editor, also when they are changed.
  useEffect(() => {
    const follow = () => setTheme(isDark() ? "dark" : "light");
    follow();
    const watch = new MutationObserver(follow);
    watch.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, [setTheme]);
  useEffect(() => {
    const hear = ({ data }: MessageEvent<ToPanel>) => {
      if (data?.type === "show") usePreview.getState().show({ name: data.name, snapshot: data.snapshot, sample: false });
    };
    addEventListener("message", hear);
    tell({ type: "ready" });
    return () => removeEventListener("message", hear);
  }, []);
  useEffect(() => {
    let last = "";
    const watch = new MutationObserver(() => {
      const { files, mode } = usePreview.getState();
      const shapes = document.querySelectorAll("[data-canvas] [data-node]").length;
      const name = files[mode]?.name ?? "";
      if (!shapes || last === `${name} ${shapes}`) return;
      last = `${name} ${shapes}`;
      tell({ type: "drawn", name, shapes });
    });
    watch.observe(document.body, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  return <Workspace embedded />;
}

createRoot(document.getElementById("root")!).render(<Providers><Panel /></Providers>);
