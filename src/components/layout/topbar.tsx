"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { QuickCreateMenu } from "@/components/layout/quick-create-menu";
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
import { createClient } from "@/lib/supabase/client";
import type { OrgRole, SessionContext } from "@/types/domain";

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Overview",
  employees: "Employees",
  onboarding: "Onboarding",
  documents: "Documents",
  activity: "Activity Logs",
  settings: "Settings",
  help: "Help",
  organization: "Organization",
  departments: "Departments",
  positions: "Positions",
  "document-requirements": "Document Requirements",
  new: "New",
  edit: "Edit",
};

const ROLE_LABELS: Record<OrgRole, string> = {
  admin: "Admin",
  hr_manager: "HR Manager",
  employee: "Employee",
};

interface BreadcrumbEntry {
  label: string;
  href: string;
}

function formatSegment(segment: string): string {
  const known = SEGMENT_LABELS[segment];
  if (known) return known;
  // UUID or opaque record ID -> concise label
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(segment)) {
    return "Details";
  }
  return segment
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function buildBreadcrumbs(pathname: string): BreadcrumbEntry[] {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) {
    return [{ label: "Overview", href: "/dashboard" }];
  }

  return segments.map((segment, index) => ({
    label: formatSegment(segment),
    href: `/${segments.slice(0, index + 1).join("/")}`,
  }));
}

export interface TopbarProps {
  session: SessionContext;
  onOpenMobileMenu: () => void;
  /** Optional slot for Wave 2 CommandPalette trigger + dialog */
  commandPaletteSlot?: React.ReactNode;
  /** Optional slot for Wave 2 NotificationPopover */
  notificationSlot?: React.ReactNode;
  /** Optional callback invoked when the default Ctrl+K button is clicked */
  onOpenCommandPalette?: () => void;
}

export function Topbar({
  session,
  onOpenMobileMenu,
  commandPaletteSlot,
  notificationSlot,
  onOpenCommandPalette,
}: TopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const breadcrumbs = React.useMemo(
    () => buildBreadcrumbs(pathname),
    [pathname],
  );

  const displayName = session.userName?.trim() || "Workspace User";
  const roleLabel = ROLE_LABELS[session.role];
  const isDark = mounted && resolvedTheme === "dark";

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
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 sm:px-6">
      {/* Left: mobile menu trigger + breadcrumbs */}
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Open navigation menu"
          onClick={onOpenMobileMenu}
          className="lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </Button>

        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex items-center gap-1.5 text-sm">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <li
                  key={crumb.href}
                  className="flex min-w-0 items-center gap-1.5"
                >
                  {index > 0 ? (
                    <ChevronRight
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                    />
                  ) : null}
                  {isLast ? (
                    <span
                      aria-current="page"
                      className="truncate font-medium text-foreground"
                    >
                      {crumb.label}
                    </span>
                  ) : (
                    <Link
                      href={crumb.href}
                      className="truncate text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {crumb.label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {/* Right: search trigger, notifications slot, theme toggle, quick create, user menu */}
      <div className="flex shrink-0 items-center gap-2">
        {/* Command Palette mount slot */}
        <div data-slot="command-palette">
          {commandPaletteSlot ?? (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open command palette"
              className="flex h-8 items-center gap-2 rounded-[6px] border border-border bg-canvas px-2.5 text-xs text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer sm:w-52 sm:justify-between"
            >
              <span className="flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Search workspace...</span>
              </span>
              <kbd className="hidden rounded-[4px] border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                Ctrl+K
              </kbd>
            </button>
          )}
        </div>

        {/* Notification Popover mount slot */}
        <div data-slot="notifications">
          {notificationSlot ?? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Notifications"
              className="text-muted-foreground hover:text-foreground"
            >
              <Bell className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Theme toggle */}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          onClick={() => setTheme(isDark ? "light" : "dark")}
          className="text-muted-foreground hover:text-foreground"
        >
          {isDark ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </Button>

        {/* Quick Create */}
        <QuickCreateMenu role={session.role} />

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Open user menu"
              className="inline-flex items-center rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              <AvatarSquare name={displayName} size="sm" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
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
              <Link href="/settings">
                <Settings className="h-4 w-4 text-muted-foreground" />
                <span>Settings</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/help">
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
    </header>
  );
}
