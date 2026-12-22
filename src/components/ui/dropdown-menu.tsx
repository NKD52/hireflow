"use client";

import type * as React from "react";
import * as RadixMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export const DropdownMenu = RadixMenu.Root;
export const DropdownMenuTrigger = RadixMenu.Trigger;
export const DropdownMenuGroup = RadixMenu.Group;
export const DropdownMenuPortal = RadixMenu.Portal;
export const DropdownMenuSub = RadixMenu.Sub;
export const DropdownMenuRadioGroup = RadixMenu.RadioGroup;

export function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: React.ComponentProps<typeof RadixMenu.SubTrigger> & { inset?: boolean }) {
  return (
    <RadixMenu.SubTrigger
      className={cn(
        "flex select-none items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-sm text-foreground outline-none cursor-pointer focus:bg-subtle data-[state=open]:bg-subtle",
        inset && "pl-8",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronRight className="ml-auto h-3.5 w-3.5 text-muted-foreground" />
    </RadixMenu.SubTrigger>
  );
}

export function DropdownMenuSubContent({
  className,
  ...props
}: React.ComponentProps<typeof RadixMenu.SubContent>) {
  return (
    <RadixMenu.SubContent
      className={cn(
        "z-50 min-w-[10rem] overflow-hidden rounded-[8px] border border-border bg-surface p-1 text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof RadixMenu.Content>) {
  return (
    <RadixMenu.Portal>
      <RadixMenu.Content
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-[11rem] overflow-hidden rounded-[8px] border border-border bg-surface p-1 text-foreground",
          className,
        )}
        {...props}
      />
    </RadixMenu.Portal>
  );
}

export function DropdownMenuItem({
  className,
  inset,
  destructive,
  ...props
}: React.ComponentProps<typeof RadixMenu.Item> & {
  inset?: boolean;
  destructive?: boolean;
}) {
  return (
    <RadixMenu.Item
      className={cn(
        "relative flex select-none items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-sm outline-none transition-colors cursor-pointer focus:bg-subtle data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
        destructive ? "text-error focus:text-error" : "text-foreground",
        inset && "pl-8",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: React.ComponentProps<typeof RadixMenu.CheckboxItem>) {
  return (
    <RadixMenu.CheckboxItem
      checked={checked}
      className={cn(
        "relative flex select-none items-center rounded-[6px] py-1.5 pl-8 pr-2.5 text-sm text-foreground outline-none transition-colors cursor-pointer focus:bg-subtle data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="absolute left-2.5 flex h-3.5 w-3.5 items-center justify-center">
        <RadixMenu.ItemIndicator>
          <Check className="h-3.5 w-3.5 text-accent" />
        </RadixMenu.ItemIndicator>
      </span>
      {children}
    </RadixMenu.CheckboxItem>
  );
}

export function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof RadixMenu.RadioItem>) {
  return (
    <RadixMenu.RadioItem
      className={cn(
        "relative flex select-none items-center rounded-[6px] py-1.5 pl-8 pr-2.5 text-sm text-foreground outline-none transition-colors cursor-pointer focus:bg-subtle data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <span className="absolute left-2.5 flex h-3.5 w-3.5 items-center justify-center">
        <RadixMenu.ItemIndicator>
          <span className="block h-1.5 w-1.5 rounded-[1px] bg-accent" />
        </RadixMenu.ItemIndicator>
      </span>
      {children}
    </RadixMenu.RadioItem>
  );
}

export function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof RadixMenu.Label> & { inset?: boolean }) {
  return (
    <RadixMenu.Label
      className={cn(
        "px-2.5 py-1.5 text-xs font-medium text-muted-foreground",
        inset && "pl-8",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof RadixMenu.Separator>) {
  return (
    <RadixMenu.Separator
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export function DropdownMenuShortcut({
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
