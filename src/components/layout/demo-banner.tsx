"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { OrgRole, SessionContext } from "@/types/domain";

const ROLE_LABELS: Record<OrgRole, string> = {
  admin: "Admin",
  hr_manager: "HR Manager",
  employee: "Employee",
};

export interface DemoBannerProps {
  session: SessionContext;
}

export function DemoBanner({ session }: DemoBannerProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [role, setRole] = React.useState<OrgRole>(session.role);
  const [switching, setSwitching] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [resetting, setResetting] = React.useState(false);

  React.useEffect(() => {
    setRole(session.role);
  }, [session.role]);

  if (!session.isDemo) {
    return null;
  }

  async function handleRoleChange(nextRole: string) {
    const typedRole = nextRole as OrgRole;
    if (typedRole === role || switching) return;

    const previousRole = role;
    setRole(typedRole);
    setSwitching(true);

    try {
      const response = await fetch("/api/demo/switch-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: typedRole }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          payload?.error?.message ?? "Unable to switch demo role",
        );
      }

      await queryClient.invalidateQueries();
      toast.success(`Switched demo view to ${ROLE_LABELS[typedRole]}`);
      router.refresh();
    } catch (err) {
      setRole(previousRole);
      toast.error(
        err instanceof Error ? err.message : "Unable to switch demo role",
      );
    } finally {
      setSwitching(false);
    }
  }

  async function handleResetDemo() {
    setResetting(true);
    try {
      const response = await fetch("/api/demo/reset", {
        method: "POST",
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          payload?.error?.message ?? "Unable to reset demo workspace",
        );
      }

      await queryClient.invalidateQueries();
      setResetOpen(false);
      setRole("admin");
      toast.success("Demo workspace restored to initial sample data");
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to reset demo workspace",
      );
    } finally {
      setResetting(false);
    }
  }

  return (
    <>
      <div
        role="region"
        aria-label="Demo workspace controls"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-subtle px-4 py-1.5 text-xs text-foreground sm:px-6"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-[2px] bg-warning"
          />
          <span className="truncate font-medium">
            Demo workspace — All data is fictional
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="hidden text-muted-foreground sm:inline">Role</span>
            <Select
              value={role}
              onValueChange={handleRoleChange}
              disabled={switching || resetting}
            >
              <SelectTrigger
                aria-label="Switch demo role"
                className="h-7 w-[132px] px-2 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="hr_manager">HR Manager</SelectItem>
                <SelectItem value="employee">Employee</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs"
            disabled={switching || resetting}
            onClick={() => setResetOpen(true)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Demo</span>
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset demo workspace?"
        description="This restores all Northstar Industries sample records, removes uploaded demo files, and resets your active role back to Admin."
        confirmLabel="Reset Demo"
        cancelLabel="Cancel"
        destructive
        loading={resetting}
        onConfirm={handleResetDemo}
      />
    </>
  );
}
