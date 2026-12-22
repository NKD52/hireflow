"use client";

import * as React from "react";
import { DemoBanner } from "@/components/layout/demo-banner";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import type { SessionContext } from "@/types/domain";

const SIDEBAR_STORAGE_KEY = "hireflow:sidebar-collapsed";

export interface AppShellProps {
  session: SessionContext;
  children: React.ReactNode;
  commandPaletteSlot?: React.ReactNode;
  notificationSlot?: React.ReactNode;
  onOpenCommandPalette?: () => void;
}

export function AppShell({
  session,
  children,
  commandPaletteSlot,
  notificationSlot,
  onOpenCommandPalette,
}: AppShellProps) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage read errors in restricted environments
    }
  }, []);

  function handleToggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-foreground">
      <DemoBanner session={session} />

      <div className="flex min-h-0 flex-1">
        <Sidebar
          session={session}
          collapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
          mobileOpen={mobileOpen}
          onMobileOpenChange={setMobileOpen}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            session={session}
            onOpenMobileMenu={() => setMobileOpen(true)}
            commandPaletteSlot={commandPaletteSlot}
            notificationSlot={notificationSlot}
            onOpenCommandPalette={onOpenCommandPalette}
          />

          <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-[1440px]">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
