"use client";

import * as React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Monitor, Moon, RotateCcw, Save, Sun, Zap } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusIndicator } from "@/components/shared/status-indicator";
import { OrgTaxonomyPanel } from "@/features/settings/org-taxonomy-panel";
import { DocumentRequirementsPanel } from "@/features/settings/document-requirements-panel";
import { LeavePoliciesPanel } from "@/features/settings/leave-policies-panel";
import type { OrgRole } from "@/types/domain";
import type { SettingsOverview } from "@/services/settings.service";

interface SettingsViewProps {
  initialData: SettingsOverview;
  role: OrgRole;
  isDemo: boolean;
}

export function SettingsView({ initialData, role, isDemo }: SettingsViewProps) {
  const { theme, setTheme } = useTheme();
  const [data, setData] = React.useState<SettingsOverview>(initialData);

  // Profile form
  const [fullName, setFullName] = React.useState(initialData.profile.fullName);
  const [savingProfile, setSavingProfile] = React.useState(false);

  // Organization form (Admin only)
  const [orgName, setOrgName] = React.useState(initialData.organization.name);
  const [timezone, setTimezone] = React.useState(
    initialData.organization.settings.timezone,
  );
  const [dateFormat, setDateFormat] = React.useState(
    initialData.organization.settings.date_format,
  );
  const [expiryWarningDays, setExpiryWarningDays] = React.useState(
    String(initialData.organization.settings.expiry_warning_days),
  );
  const [savingOrg, setSavingOrg] = React.useState(false);

  // Demo reset confirm
  const [resetOpen, setResetOpen] = React.useState(false);

  const isHrOrAdmin = role === "admin" || role === "hr_manager";
  const isAdmin = role === "admin";

  const refresh = React.useCallback(async () => {
    const res = await fetch("/api/settings/organization", { cache: "no-store" });
    if (res.ok) {
      const fresh = (await res.json()) as SettingsOverview;
      setData(fresh);
    }
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/settings/organization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "profile", fullName: fullName.trim() }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to update profile");
      }
      toast.success("Personal profile updated");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveOrganization(e: React.FormEvent) {
    e.preventDefault();
    setSavingOrg(true);
    try {
      const res = await fetch("/api/settings/organization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "organization",
          name: orgName.trim(),
          timezone: timezone.trim(),
          dateFormat: dateFormat.trim(),
          expiryWarningDays: Number(expiryWarningDays) || 30,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to save organization");
      }
      toast.success("Organization settings saved");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingOrg(false);
    }
  }

  async function handleDemoReset() {
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Demo reset failed");
      }
      toast.success("Demo workspace reset to Northstar Industries defaults");
      setResetOpen(false);
      window.location.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    }
  }

  const usedMb = data.demoStorage
    ? (data.demoStorage.usedBytes / (1024 * 1024)).toFixed(2)
    : "0.00";
  const limitMb = data.demoStorage
    ? (data.demoStorage.limitBytes / (1024 * 1024)).toFixed(0)
    : "25";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Workspace Settings
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure personal preferences, HR taxonomy, document templates, and
            workspace defaults.
          </p>
        </div>
        {isHrOrAdmin ? (
          <Button variant="secondary" size="sm" asChild>
            <Link href="/settings/automations">
              <Zap className="mr-1.5 h-3.5 w-3.5 text-accent" />
              Workflow Automations
            </Link>
          </Button>
        ) : null}
      </div>

      <Tabs defaultValue="profile" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1 justify-start">
          <TabsTrigger value="profile">Personal Profile</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          {isDemo ? <TabsTrigger value="demo">Demo Reset</TabsTrigger> : null}
          {isHrOrAdmin ? (
            <>
              <TabsTrigger value="departments">Departments</TabsTrigger>
              <TabsTrigger value="positions">Job Positions</TabsTrigger>
              <TabsTrigger value="requirements">
                Document Requirements
              </TabsTrigger>
              <TabsTrigger value="leave-policies">
                Leave &amp; Holidays
              </TabsTrigger>
            </>
          ) : null}
          {isAdmin ? (
            <TabsTrigger value="organization">Organization Info</TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="profile">
          <form
            onSubmit={handleSaveProfile}
            className="max-w-lg space-y-4 rounded-[8px] border border-border bg-surface p-5"
          >
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Personal Profile
              </h2>
              <p className="text-xs text-muted-foreground">
                Your display name appears in activity logs and document reviews.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-name">Full Name</Label>
              <Input
                id="profile-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Email</Label>
              <Input
                id="profile-email"
                value={data.profile.email}
                disabled
                className="opacity-70"
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={savingProfile}>
                <Save className="mr-1.5 h-4 w-4" />
                {savingProfile ? "Saving..." : "Save Profile"}
              </Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="appearance">
          <div className="max-w-lg space-y-4 rounded-[8px] border border-border bg-surface p-5">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Theme & Appearance
              </h2>
              <p className="text-xs text-muted-foreground">
                Choose your preferred interface theme. Stored locally for your
                browser session.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant={theme === "light" ? "default" : "outline"}
                onClick={() => setTheme("light")}
              >
                <Sun className="mr-1.5 h-4 w-4" />
                Light
              </Button>
              <Button
                type="button"
                variant={theme === "dark" ? "default" : "outline"}
                onClick={() => setTheme("dark")}
              >
                <Moon className="mr-1.5 h-4 w-4" />
                Dark
              </Button>
              <Button
                type="button"
                variant={theme === "system" ? "default" : "outline"}
                onClick={() => setTheme("system")}
              >
                <Monitor className="mr-1.5 h-4 w-4" />
                System
              </Button>
            </div>
          </div>
        </TabsContent>

        {isDemo ? (
          <TabsContent value="demo">
            <div className="max-w-lg space-y-4 rounded-[8px] border border-border bg-surface p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Isolated Demo Workspace
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Resetting clears all custom edits and uploads, restores all
                    120 Northstar Industries employees, and switches your role
                    back to Admin.
                  </p>
                </div>
                <StatusIndicator tone="accent" label="Demo" variant="tag" />
              </div>

              <div className="rounded-[6px] border border-border bg-subtle p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Storage used</span>
                  <span className="font-mono-tabular font-medium text-foreground">
                    {usedMb} MB / {limitMb} MB
                  </span>
                </div>
                {data.organization.expiresAt ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Session TTL</span>
                    <span className="font-mono-tabular text-foreground">
                      {new Date(data.organization.expiresAt).toLocaleString()}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="flex justify-end">
                <Button
                  variant="destructive"
                  onClick={() => setResetOpen(true)}
                >
                  <RotateCcw className="mr-1.5 h-4 w-4" />
                  Reset Demo Workspace
                </Button>
              </div>
            </div>
          </TabsContent>
        ) : null}

        {isHrOrAdmin ? (
          <>
            <TabsContent value="departments">
              <OrgTaxonomyPanel
                mode="departments"
                departments={data.departments}
                positions={data.positions}
                onMutated={refresh}
              />
            </TabsContent>

            <TabsContent value="positions">
              <OrgTaxonomyPanel
                mode="positions"
                departments={data.departments}
                positions={data.positions}
                onMutated={refresh}
              />
            </TabsContent>

            <TabsContent value="requirements">
              <DocumentRequirementsPanel
                positions={data.positions}
                documentTypes={data.documentTypes}
                positionRequirements={data.positionRequirements}
                onMutated={refresh}
              />
            </TabsContent>

            <TabsContent value="leave-policies">
              <LeavePoliciesPanel />
            </TabsContent>
          </>
        ) : null}

        {isAdmin ? (
          <TabsContent value="organization">
            <form
              onSubmit={handleSaveOrganization}
              className="max-w-lg space-y-4 rounded-[8px] border border-border bg-surface p-5"
            >
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Organization Information
                </h2>
                <p className="text-xs text-muted-foreground">
                  Admin-only workspace configuration persisted to PostgreSQL and
                  recorded in the audit log.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="org-name">Organization Name</Label>
                <Input
                  id="org-name"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="org-tz">Default Timezone</Label>
                  <Input
                    id="org-tz"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-date-fmt">Date Format</Label>
                  <Input
                    id="org-date-fmt"
                    value={dateFormat}
                    onChange={(e) => setDateFormat(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="org-expiry-days">
                  Default Document Expiry Warning (days)
                </Label>
                <Input
                  id="org-expiry-days"
                  type="number"
                  min={1}
                  max={365}
                  value={expiryWarningDays}
                  onChange={(e) => setExpiryWarningDays(e.target.value)}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={savingOrg}>
                  <Save className="mr-1.5 h-4 w-4" />
                  {savingOrg ? "Saving..." : "Save Organization"}
                </Button>
              </div>
            </form>
          </TabsContent>
        ) : null}
      </Tabs>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset demo workspace?"
        description="This permanently deletes custom uploads and edits in your demo workspace and re-seeds the 120 Northstar Industries records."
        confirmLabel="Reset Workspace"
        onConfirm={handleDemoReset}
      />
    </div>
  );
}
