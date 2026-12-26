"use client";

import { TriangleAlert } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePreview } from "@/stores/preview";

const Code = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-lg bg-muted p-2.5 font-mono text-xs leading-relaxed">{children}</pre>;

export function ImportDialog({ openFile, onSample }: { openFile: (file: File) => void; onSample?: () => void }) {
  const { importing, error, set } = usePreview();
  const picker = useRef<HTMLInputElement>(null);
  return (
    <Dialog open={importing} onOpenChange={(v) => set({ importing: v, error: null })}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Import Terraform file</DialogTitle>
          <DialogDescription>Choose a JSON plan, a JSON state or a raw .tfstate file, or paste the text of terraform plan anywhere on the page. Files stay in this browser tab.</DialogDescription>
        </DialogHeader>
        <button type="button" onClick={() => picker.current?.click()} className="flex h-28 w-full items-center justify-center rounded-lg border border-dashed border-primary bg-brand-wash/60 text-sm font-medium text-brand-ink outline-none hover:bg-brand-wash focus-visible:ring-3 focus-visible:ring-ring/50">
          Drop a file here or click to browse
        </button>
        <input
          ref={picker}
          type="file"
          hidden
          accept=".json,.tfstate,.backup,.txt,.log"
          onChange={(e) => {
            if (e.target.files?.[0]) openFile(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {error && <p role="alert" className="flex items-start gap-2 text-sm text-delete"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0 break-words">{error}</span></p>}
        <div className="min-w-0 space-y-1.5 text-sm">
          <p className="font-medium">From the terminal, without a file</p>
          <Code>{"npm install -g tfpreview\nterraform plan -out=tfplan\ntfpreview tfplan"}</Code>
          <p className="pt-1.5 font-medium">For a plan</p>
          <Code>{"terraform plan -out=tfplan\nterraform show -json tfplan > plan.json"}</Code>
          <p className="pt-1.5 font-medium">For the state</p>
          <Code>{"terraform show -json > state.json"}</Code>
        </div>
        <p className="text-sm text-muted-foreground">Keep these files private. A secret that nothing marks as sensitive may be visible.</p>
        <Button variant="ghost" className="justify-self-start" onClick={onSample}>Open the sample</Button>
      </DialogContent>
    </Dialog>
  );
}
