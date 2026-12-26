"use client";

import { useQuery } from "@tanstack/react-query";
import { FileText, List, Menu, Network, TriangleAlert, Upload, Variable } from "lucide-react";
import { useEffect } from "react";
import { AttributeList } from "@/components/attribute-list";
import { Float, FloatButton } from "@/components/float";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { leaveLink, useLink } from "@/hooks/use-link";
import { useOpenFile } from "@/hooks/use-open-file";
import { useFile, usePreview, type View } from "@/stores/preview";
import { DiagramView } from "./diagram/canvas";
import { HelpDialog } from "./help-dialog";
import { ImportDialog } from "./import-dialog";
import { Inspector } from "./inspector/inspector";
import { ResourceTable } from "./resources/resource-table";
import { Sidebar } from "./resources/sidebar";
import { RiskBanner } from "./risk-banner";
import { ShareButton } from "./share-button";

const VIEWS: [View, string, typeof List][] = [["architecture", "Architecture", Network], ["list", "List", List], ["outputs", "Outputs", Variable]];

/** `embedded` in an editor, which opens the files and has the colours. */
export function Workspace({ embedded = false }: { embedded?: boolean }) {
  const { files, view, sidebar, importing, set, open } = usePreview();
  const file = useFile();
  const { openFile, dragging } = useOpenFile();
  const linked = useLink();
  // Something to look at from the start, until a file is opened.
  const sample = useQuery({
    queryKey: ["sample"],
    queryFn: async () => {
      const res = await fetch("/samples/sample.plan.json");
      if (!res.ok) throw new Error("The sample could not be loaded.");
      return res.text();
    },
    enabled: !embedded && !linked && !files.plan && !files.state,
  });
  const openSample = async () => {
    const text = sample.data ?? (await sample.refetch()).data;
    if (!text) return;
    open(text, "sample.plan.json", true);
    leaveLink();
  };
  useEffect(() => {
    const now = usePreview.getState().files;
    if (!linked && sample.data && !now.plan && !now.state) open(sample.data, "sample.plan.json", true);
  }, [linked, sample.data, open]);

  const snapshot = file?.snapshot;
  const notes = snapshot ? [...snapshot.warnings, ...(snapshot.drift.length ? [`Changed outside of Terraform: ${snapshot.drift.slice(0, 4).join(", ")}${snapshot.drift.length > 4 ? ` and ${snapshot.drift.length - 4} more` : ""}`] : [])] : [];

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-[66px] shrink-0 items-center gap-1.5 border-b px-3 sm:gap-3 sm:px-5">
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Resources" aria-expanded={sidebar} onClick={() => set({ sidebar: !sidebar })}><Menu /></Button>
        <Logo />
        <h1 className="text-lg font-bold tracking-tight whitespace-nowrap">TF Preview</h1>
        {file && (
          <div className="hidden min-w-0 items-center gap-2.5 text-sm md:flex">
            <span className="mx-1 text-border">/</span>
            <FileText className="size-4 shrink-0" />
            <span className="truncate">{file.name}</span>
            {file.sample && <Badge variant="outline" className="rounded-md font-normal text-muted-foreground">Sample</Badge>}
            {snapshot?.terraformVersion && <span className="text-xs whitespace-nowrap text-muted-foreground">Terraform {snapshot.terraformVersion}</span>}
          </div>
        )}
        <span className="flex-1" />
        {!embedded && <ThemeToggle />}
        <HelpDialog />
        {!embedded && file && <ShareButton file={file} />}
        {!embedded && <Button className="h-9 px-3.5" onClick={() => set({ importing: true, error: null })} aria-label="Import file"><Upload /> <span className="hidden sm:inline">Import file</span></Button>}
      </header>
      <div className="relative flex min-h-0 flex-1">
        <Sidebar />
        {sidebar && <button type="button" aria-label="Close the list" className="absolute inset-0 z-20 bg-black/20 lg:hidden" onClick={() => set({ sidebar: false })} />}
        <main className="flex min-w-0 flex-1 flex-col bg-canvas">
          {snapshot && <RiskBanner snapshot={snapshot} />}
          {notes.map((n) => (
            <p key={n} className="flex items-start gap-2 border-b bg-replace-wash px-5 py-2 text-[13px]"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-replace" /> <span className="min-w-0 break-words">{n}</span></p>
          ))}
          <div className="@container relative flex min-h-0 flex-1 flex-col">
            {!file && <p className="m-auto p-6 text-sm text-muted-foreground">{sample.error || importing ? "Import a plan or a state to begin." : "Loading…"}</p>}
            {file && view === "architecture" && <DiagramView />}
            {file && view === "list" && <ResourceTable />}
            {file && view === "outputs" && <div className="mx-5 mt-20 mb-5 min-h-0 flex-1 overflow-y-auto rounded-[10px] border bg-background p-5"><AttributeList attributes={file.snapshot.outputs} /></div>}
            {file && (
              <Float role="group" aria-label="View" className="absolute top-5 left-5">
                {VIEWS.filter(([v]) => v !== "outputs" || file.snapshot.outputs.length).map(([value, name, Icon]) => (
                  <FloatButton key={value} aria-pressed={view === value} onClick={() => set({ view: value })}><Icon /> {name}</FloatButton>
                ))}
              </Float>
            )}
          </div>
        </main>
        {file && view !== "outputs" && <Inspector />}
      </div>
      <ImportDialog openFile={(f) => void openFile(f)} onSample={embedded ? undefined : () => void openSample()} />
      {dragging && <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center border-4 border-primary bg-background/80 text-lg font-medium">Drop it to open</div>}
    </div>
  );
}
