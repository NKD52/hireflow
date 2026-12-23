"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  CalendarDays,
  CheckSquare,
  ChevronsUpDown,
  ClipboardList,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { canAccessRoute } from "@/lib/permissions/rbac";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import type { OrgRole, SessionContext } from "@/types/domain";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { label: "Employees", href: "/employees", icon: Users },
      { label: "Onboarding", href: "/onboarding", icon: ClipboardList },
      { label: "Documents", href: "/documents", icon: FileText },
      { label: "Leave Management", href: "/leave", icon: CalendarDays },
      { label: "Tasks", href: "/tasks", icon: CheckSquare },
    ],
  },
  {
    label: "Insights",
    items: [
      { label: "Reports", href: "/reports", icon: BarChart3 },
      { label: "Activity Logs", href: "/activity", icon: Activity },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Automations", href: "/settings/automations", icon: Zap },
      { label: "Settings", href: "/settings", icon: Settings },
      { label: "Help", href: "/help", icon: HelpCircle },
    ],
  },
];

const ROLE_LABELS: Record<OrgRole, string> = {
  admin: "Admin",
  hr_manager: "HR Manager",
  employee: "Employee",
};

function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/dashboard" || href === "/settings") {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface SidebarBodyProps {
  session: SessionContext;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  showCollapseToggle?: boolean;
}

function SidebarBody({
  session,
  collapsed,
  onToggleCollapse,
  onNavigate,
  showCollapseToggle = false,
}: SidebarBodyProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = React.useState(false);

  const displayName = session.userName?.trim() || "Workspace User";
  const roleLabel = ROLE_LABELS[session.role];

  const visibleGroups = React.useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          canAccessRoute(session.role, item.href),
        ),
      })).filter((group) => group.items.length > 0),
    [session.role],
  );

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw error;
      }
      queryClient.clear();
      onNavigate?.();
      router.replace("/login");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to sign out right now",
      );
      setSigningOut(false);
    }
  }

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex h-full flex-col bg-surface text-foreground">
        {/* Workspace header */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-border px-3",
            collapsed ? "justify-center" : "justify-between gap-2",
          )}
        >
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className={cn(
              "flex min-w-0 items-center gap-2.5 rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              collapsed && "justify-center",
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-transparent bg-accent font-mono text-xs font-semibold text-accent-foreground">
              HF
            </span>
            {!collapsed ? (
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-semibold text-foreground">
                  HireFlow
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {session.orgName}
                </div>
              </div>
            ) : null}
          </Link>

          {showCollapseToggle && !collapsed ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Collapse sidebar"
              onClick={onToggleCollapse}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          ) : null}
        </div>

        {/* Navigation groups */}
        <nav
          aria-label="Primary navigation"
          className="flex-1 overflow-y-auto px-2 py-3"
        >
          <div className="flex flex-col gap-5">
            {visibleGroups.map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                {!collapsed ? (
                  <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </div>
                ) : null}

                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isNavItemActive(pathname, item.href);

                  const linkEl = (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-9 items-center gap-2.5 rounded-[6px] border px-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                        collapsed && "justify-center px-0",
                        active
                          ? "border-border bg-subtle text-foreground"
                          : "border-transparent text-muted-foreground hover:bg-subtle hover:text-foreground",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active ? "text-accent" : "text-muted-foreground",
                        )}
                      />
                      {!collapsed ? (
                        <span className="truncate">{item.label}</span>
                      ) : null}
                    </Link>
                  );

                  if (collapsed) {
                    return (
                      <Tooltip key={item.href}>
                        <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                        <TooltipContent side="right">
                          {item.label}
                        </TooltipContent>
                      </Tooltip>
                    );
                  }

                  return linkEl;
                })}
              </div>
            ))}
          </div>
        </nav>

        {/* Expand button when collapsed */}
        {showCollapseToggle && collapsed ? (
          <div className="flex justify-center border-t border-border py-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Expand sidebar"
                  onClick={onToggleCollapse}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Expand sidebar</TooltipContent>
            </Tooltip>
          </div>
        ) : null}

        {/* User footer */}
        <div className="shrink-0 border-t border-border p-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Account menu"
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[6px] border border-transparent p-1.5 text-left transition-colors hover:border-border hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer",
                  collapsed && "justify-center",
                )}
              >
                <AvatarSquare name={displayName} size="sm" />
                {!collapsed ? (
                  <>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate text-xs font-medium text-foreground">
                        {displayName}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {roleLabel}
                      </div>
                    </div>
                    <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </>
                ) : null}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side={collapsed ? "right" : "top"}
              align="start"
              className="w-56"
            >
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col gap-0.5">
                  <span className="truncate text-xs font-medium text-foreground">
                    {displayName}
                  </span>
                  {session.userEmail ? (
                    <span className="truncate text-[11px] text-muted-foreground">
                      {session.userEmail}
                    </span>
                  ) : null}
                  <span className="text-[11px] text-muted-foreground">
                    {roleLabel} · {session.orgName}
                  </span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/settings" onClick={onNavigate}>
                  <Settings className="h-4 w-4 text-muted-foreground" />
                  <span>Settings</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/help" onClick={onNavigate}>
                  <HelpCircle className="h-4 w-4 text-muted-foreground" />
                  <span>Help</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                destructive
                disabled={signingOut}
                onSelect={handleSignOut}
              >
                <LogOut className="h-4 w-4" />
                <span>{signingOut ? "Signing out..." : "Sign out"}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </TooltipProvider>
  );
}

export interface SidebarProps {
  session: SessionContext;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}

export function Sidebar({
  session,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onMobileOpenChange,
}: SidebarProps) {
  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={cn(
          "hidden shrink-0 border-r border-border transition-[width] duration-150 lg:block",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className="sticky top-0 h-full">
          <SidebarBody
            session={session}
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            showCollapseToggle
          />
        </div>
      </aside>

      {/* Mobile drawer sidebar */}
      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-64 max-w-[85vw] rounded-none p-0"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Workspace navigation</SheetTitle>
            <SheetDescription>
              Navigate HireFlow workspace sections and account actions.
            </SheetDescription>
          </SheetHeader>
          <SidebarBody
            session={session}
            collapsed={false}
            onNavigate={() => onMobileOpenChange(false)}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
