"use client";

import { Link2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { linkTo, type Link } from "@/domain/share/codec";
import type { OpenFile } from "@/stores/preview";

type Result = (Link & { copied: boolean }) | { error: string };

/** Safari copies only while it handles the click, so it is given the promise and not the finished link. */
async function copy(link: Promise<Link>): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": link.then((l) => new Blob([l.url], { type: "text/plain" })) })]);
    return true;
  } catch {
    // Older browsers take no promise.
    return link.then((l) => navigator.clipboard.writeText(l.url)).then(() => true, () => false);
  }
}

/** Copies a link that opens the same plan or state, as the tfpreview command makes it. */
export function ShareButton({ file: { name, snapshot } }: { file: OpenFile }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  const share = async () => {
    setBusy(true);
    try {
      const link = linkTo(location.origin + location.pathname, { name, snapshot });
      const copied = await copy(link);
      setResult({ ...(await link), copied });
    } catch (e) {
      setResult({ error: (e as Error).message });
    }
    setBusy(false);
    setOpen(true);
  };

  const failed = result && "error" in result;
  return (
    <>
      <Button variant="outline" className="h-9 px-2.5 sm:px-3.5" disabled={busy} onClick={() => void share()} aria-label="Copy link"><Link2 /> <span className="hidden sm:inline">Copy link</span></Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>{!result || failed ? "No link was made" : result.copied ? "Link copied" : "Copy this link"}</DialogTitle>
            <DialogDescription>{!result ? "" : failed ? result.error : `It opens this ${snapshot.kind} as it is here. The ${snapshot.kind} is in the link itself, and is not uploaded.`}</DialogDescription>
          </DialogHeader>
          {result && !failed && (
            <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
              {!result.copied && <Input ref={field} readOnly value={result.url} aria-label="Link" className="font-mono" onFocus={() => field.current?.select()} />}
              <p><b className="font-semibold text-foreground">Anyone with the link can read the {snapshot.kind}.</b> Values that Terraform marks as sensitive are hidden, but names, addresses and other settings are not.</p>
              {result.without.length > 0 && <p>Left out, to make it fit: {result.without.join(", ")}.</p>}
              {result.url.length > 8000 && <p>It is {result.url.length.toLocaleString("en")} characters long. Some chat and mail apps cut long links. If it does not open, send the file instead.</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
