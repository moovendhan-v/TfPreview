"use client";

import { useMutation } from "@tanstack/react-query";
import { Check, ClipboardCopy, FileUp, Lock, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useOpenFile } from "@/hooks/use-open-file";
import { cn } from "@/lib/utils";
import { usePreview } from "@/stores/preview";

const COMMANDS = [
  { title: "Preview a plan", note: "What will be created, changed and destroyed", lines: ["terraform plan -out tfplan", "terraform show -json tfplan > plan.json"] },
  { title: "Preview the state", note: "What exists now", lines: ["terraform show -json > state.json"] },
];

function Command({ title, note, lines }: (typeof COMMANDS)[number]) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="min-w-0">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          <p className="text-sm text-muted-foreground">{note}</p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={copy} aria-label={`Copy the commands: ${title}`}>
          {copied ? <Check /> : <ClipboardCopy />}
        </Button>
      </div>
      <pre className="mt-2 overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs leading-relaxed">{lines.join("\n")}</pre>
    </div>
  );
}

export function Start() {
  const { openFile, dragging } = useOpenFile();
  const { open, error, fail } = usePreview();
  const picker = useRef<HTMLInputElement>(null);
  const sample = useMutation({
    mutationFn: async (name: "plan" | "state") => {
      const res = await fetch(`/samples/${name}.json`);
      if (!res.ok) throw new Error("The sample could not be loaded.");
      open(await res.text(), `sample-${name}.json`);
    },
    onError: (e) => fail(e.message),
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-14 items-center gap-2.5 px-4 sm:px-6">
        <Logo />
        <span className="font-semibold">TfPreview</span>
        <span className="flex-1" />
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-4 pt-4 pb-20 sm:px-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">See your Terraform plan before you apply it</h1>
          <p className="mt-3 max-w-xl text-muted-foreground">Open a plan or a state file to get an architecture diagram of it, with everything that will be created, changed or destroyed marked.</p>
        </div>

        <div className={cn("flex flex-col items-center gap-4 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors", dragging && "border-primary bg-primary/5")}>
          <FileUp className="size-8 text-muted-foreground" strokeWidth={1.5} />
          <div>
            <p className="font-medium">{dragging ? "Drop it to open" : "Drop a plan or state file here"}</p>
            <p className="mt-1 text-sm text-muted-foreground">plan.json, state.json, terraform.tfstate, or paste the text of terraform plan</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="lg" onClick={() => picker.current?.click()}>Choose file</Button>
            <Button size="lg" variant="outline" disabled={sample.isPending} onClick={() => sample.mutate("plan")}>Try a sample plan</Button>
            <Button size="lg" variant="outline" disabled={sample.isPending} onClick={() => sample.mutate("state")}>Try a sample state</Button>
          </div>
          <input ref={picker} type="file" hidden accept=".json,.tfstate,.backup,.txt,.log" onChange={(e) => e.target.files?.[0] && void openFile(e.target.files[0])} />
        </div>

        {error && (
          <p role="alert" className="-mt-4 flex items-start gap-2 text-sm text-destructive">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}

        <div className="grid gap-6 sm:grid-cols-2">{COMMANDS.map((c) => <Command key={c.title} {...c} />)}</div>

        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" />
          Files are read in this browser and never uploaded or saved. Sensitive values are hidden.
        </p>
      </main>
    </div>
  );
}
