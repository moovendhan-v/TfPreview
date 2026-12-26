"use client";

import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export const HelpDialog = () => (
  <Dialog>
    <DialogTrigger asChild><Button variant="ghost" size="icon" aria-label="How to use"><CircleHelp /></Button></DialogTrigger>
    <DialogContent className="sm:max-w-[460px]">
      <DialogHeader>
        <DialogTitle>Explore your infrastructure</DialogTitle>
        <DialogDescription>Select a resource to see what changes. Drag to move, scroll to zoom, and press / to search.</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
        <p>An arrow leads from a resource to what it uses. A dashed one means that an IAM policy gives access. Connections come from the configuration, or from the ids in a state.</p>
        <p>Policies, rules and attachments are left out of the drawing until you turn on supporting resources. Whatever is destroyed or replaced is always drawn, and the list has everything.</p>
        <p>In a large drawing, what stays the same is folded into one card, and so are copies of a resource that change alike. Click a card to open it.</p>
        <p>State shows the file you imported, or what a plan says there was before it. Nothing here runs Terraform.</p>
      </div>
    </DialogContent>
  </Dialog>
);
