"use client";

import Link from "next/link";
import {
  CalendarPlus,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  Plus,
  Upload,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { OrgRole } from "@/types/domain";

export interface QuickCreateMenuProps {
  role: OrgRole;
}

export function QuickCreateMenu({ role }: QuickCreateMenuProps) {
  const canManagePeople = role === "admin" || role === "hr_manager";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="default" className="gap-1.5">
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Quick Create</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-80" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Create</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {canManagePeople ? (
          <>
            <DropdownMenuItem asChild>
              <Link href="/employees?action=new">
                <UserPlus className="h-4 w-4 text-muted-foreground" />
                <span>Add Employee</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/onboarding?action=new">
                <ClipboardList className="h-4 w-4 text-muted-foreground" />
                <span>Start Onboarding</span>
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem asChild>
          <Link href="/documents?action=upload">
            <Upload className="h-4 w-4 text-muted-foreground" />
            <span>Upload Document</span>
          </Link>
        </DropdownMenuItem>
        {canManagePeople ? (
          <DropdownMenuItem asChild>
            <Link href="/tasks?action=new">
              <CheckSquare className="h-4 w-4 text-muted-foreground" />
              <span>Create Task</span>
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          <Link href="/leave?action=new">
            <CalendarPlus className="h-4 w-4 text-muted-foreground" />
            <span>Request Leave</span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
