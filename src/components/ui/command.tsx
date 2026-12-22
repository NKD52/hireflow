"use client";

import type * as React from "react";
import { Command as CmdkCommand } from "cmdk";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export function Command({
  className,
  ...props
}: React.ComponentProps<typeof CmdkCommand>) {
  return (
    <CmdkCommand
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-[8px] bg-surface text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function CommandDialog({
  title = "Command palette",
  children,
  ...props
}: React.ComponentProps<typeof Dialog> & { title?: string }) {
  return (
    <Dialog {...props}>
      <DialogContent
        showCloseButton={false}
        className="overflow-hidden p-0 max-w-xl"
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <Command className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof CmdkCommand.Input>) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-3">
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
      <CmdkCommand.Input
        className={cn(
          "flex h-11 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    </div>
  );
}

export function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CmdkCommand.List>) {
  return (
    <CmdkCommand.List
      className={cn("max-h-80 overflow-y-auto overflow-x-hidden p-1.5", className)}
      {...props}
    />
  );
}

export function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CmdkCommand.Empty>) {
  return (
    <CmdkCommand.Empty
      className={cn("py-8 text-center text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CmdkCommand.Group>) {
  return (
    <CmdkCommand.Group
      className={cn("overflow-hidden py-1 text-foreground", className)}
      {...props}
    />
  );
}

export function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CmdkCommand.Separator>) {
  return (
    <CmdkCommand.Separator
      className={cn("-mx-1.5 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export function CommandItem({
  className,
  ...props
}: React.ComponentProps<typeof CmdkCommand.Item>) {
  return (
    <CmdkCommand.Item
      className={cn(
        "relative flex select-none items-center gap-2 rounded-[6px] px-2.5 py-2 text-sm text-foreground outline-none cursor-pointer data-[selected=true]:bg-subtle data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

export function CommandShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("ml-auto font-mono text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}
