"use client";

import { FolderOpen, TriangleAlert, X } from "lucide-react";
import { useRef } from "react";
import { AttributeList } from "@/components/attribute-list";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOpenFile } from "@/hooks/use-open-file";
import { usePreview, type View } from "@/stores/preview";
import { DiagramView } from "./diagram/canvas";
import { Inspector } from "./inspector/inspector";
import { ResourceTable } from "./resources/resource-table";
import { Sidebar } from "./resources/sidebar";
import { Summary } from "./summary/summary";

export function Workspace() {
  const { snapshot, name, view, set, close, error, fail } = usePreview();
  const { openFile, dragging } = useOpenFile();
  const picker = useRef<HTMLInputElement>(null);
  if (!snapshot) return null;
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b px-4">
        <button type="button" onClick={close} aria-label="Back to the start" className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><Logo /></button>
        <span className="hidden min-w-0 truncate text-sm font-medium sm:inline">{name}</span>
        <Badge variant="secondary" className="hidden sm:inline-flex">{snapshot.kind === "plan" ? "Plan" : "State"}</Badge>
        {snapshot.terraformVersion && <span className="hidden text-xs text-muted-foreground lg:inline">Terraform {snapshot.terraformVersion}</span>}
        <span className="flex-1" />
        <Tabs value={view} onValueChange={(v) => set({ view: v as View })}>
          <TabsList>
            <TabsTrigger value="diagram">Diagram</TabsTrigger>
            <TabsTrigger value="resources">Resources</TabsTrigger>
            {snapshot.outputs.length > 0 && <TabsTrigger value="outputs">Outputs</TabsTrigger>}
          </TabsList>
        </Tabs>
        <span className="hidden flex-1 md:block" />
        <Button variant="outline" onClick={() => picker.current?.click()} aria-label="Open another file"><FolderOpen /> <span className="hidden sm:inline">Open</span></Button>
        <span className="hidden sm:block"><ThemeToggle /></span>
        <input
          ref={picker}
          type="file"
          hidden
          accept=".json,.tfstate,.backup,.txt,.log"
          onChange={(e) => {
            if (e.target.files?.[0]) void openFile(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </header>
      {error && (
        <p role="alert" className="flex items-center gap-2 border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <TriangleAlert className="size-4 shrink-0" /> <span className="flex-1">{error}</span>
          <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => fail(null)}><X /></Button>
        </p>
      )}
      <Summary />
      <div className="relative flex min-h-0 flex-1">
        {view === "diagram" && <Sidebar />}
        <main className="flex min-w-0 flex-1 flex-col">
          {view === "diagram" && <DiagramView />}
          {view === "resources" && <ResourceTable />}
          {view === "outputs" && <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"><div className="max-w-2xl"><AttributeList attributes={snapshot.outputs} /></div></div>}
        </main>
        {view !== "outputs" && <Inspector />}
      </div>
      {dragging && <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-4 border-primary bg-background/80 text-lg font-medium">Drop it to open</div>}
    </div>
  );
}
