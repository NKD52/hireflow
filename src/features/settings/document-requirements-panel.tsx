"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { SettingsOverview } from "@/services/settings.service";

interface DocumentRequirementsPanelProps {
  positions: SettingsOverview["positions"];
  documentTypes: SettingsOverview["documentTypes"];
  positionRequirements: SettingsOverview["positionRequirements"];
  onMutated: () => Promise<void>;
}

export function DocumentRequirementsPanel({
  positions,
  documentTypes,
  positionRequirements,
  onMutated,
}: DocumentRequirementsPanelProps) {
  const [selectedPositionId, setSelectedPositionId] = React.useState(
    positions[0]?.id ?? "",
  );
  const [newDocTypeName, setNewDocTypeName] = React.useState("");
  const [newDocTypeCategory, setNewDocTypeCategory] = React.useState("Identity");
  const [newDocRequiresExpiry, setNewDocRequiresExpiry] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const reqMap = React.useMemo(() => {
    const map = new Map<
      string,
      SettingsOverview["positionRequirements"][number]
    >();
    for (const r of positionRequirements) {
      if (r.positionId === selectedPositionId) {
        map.set(r.documentTypeId, r);
      }
    }
    return map;
  }, [positionRequirements, selectedPositionId]);

  async function handleToggleRequirement(
    documentTypeId: string,
    enabled: boolean,
    requiresExpiration: boolean,
  ) {
    if (!selectedPositionId) return;
    setBusy(true);
    try {
      const existing = reqMap.get(documentTypeId);
      if (enabled) {
        const res = await fetch("/api/documents/requirements", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            positionId: selectedPositionId,
            documentTypeId,
            isMandatory: true,
            requiresExpiration,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error?.message ?? "Failed to save template");
        }
        toast.success("Position document requirement enabled");
      } else if (existing) {
        const res = await fetch("/api/documents/requirements", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: existing.id }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error?.message ?? "Failed to remove template");
        }
        toast.success("Position document requirement removed");
      }
      await onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateDocType(e: React.FormEvent) {
    e.preventDefault();
    if (!newDocTypeName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/settings/document-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newDocTypeName.trim(),
          category: newDocTypeCategory.trim() || "General",
          requiresExpiration: newDocRequiresExpiry,
          isMandatoryDefault: false,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to create document type");
      }
      toast.success(`Document type "${newDocTypeName.trim()}" added`);
      setNewDocTypeName("");
      setNewDocRequiresExpiry(false);
      await onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteDocType(id: string) {
    try {
      const res = await fetch("/api/settings/document-types", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to delete document type");
      }
      toast.success("Document type deleted");
      await onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <div className="space-y-6">
      {/* Position Requirement Template Selector */}
      <div className="space-y-3 rounded-[8px] border border-border bg-surface p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Position Document Requirement Templates
            </h3>
            <p className="text-xs text-muted-foreground">
              Choose which documents are automatically required when onboarding
              a new hire into a specific position.
            </p>
          </div>
          <select
            aria-label="Select position"
            value={selectedPositionId}
            onChange={(e) => setSelectedPositionId(e.target.value)}
            className="flex h-9 w-full sm:w-64 rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
          >
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-hidden rounded-[6px] border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Req</TableHead>
                <TableHead>Document Type</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Tracks Expiry</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documentTypes.map((dt) => {
                const activeReq = reqMap.get(dt.id);
                return (
                  <TableRow key={dt.id}>
                    <TableCell>
                      <Checkbox
                        disabled={busy || !selectedPositionId}
                        checked={Boolean(activeReq)}
                        onCheckedChange={(checked) =>
                          handleToggleRequirement(
                            dt.id,
                            checked === true,
                            dt.requiresExpiration,
                          )
                        }
                      />
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      {dt.name}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {dt.category}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {dt.requiresExpiration
                        ? `Yes (${dt.defaultExpiryWarningDays}d warning)`
                        : "No"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Document Types Catalog */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          Document Types Catalog
        </h3>
        <form
          onSubmit={handleCreateDocType}
          className="grid grid-cols-1 gap-3 rounded-[8px] border border-border bg-surface p-4 sm:grid-cols-[1fr_160px_auto_auto] sm:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="new-dt-name">Document Type Name</Label>
            <Input
              id="new-dt-name"
              value={newDocTypeName}
              onChange={(e) => setNewDocTypeName(e.target.value)}
              placeholder="e.g., Security Clearance"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-dt-cat">Category</Label>
            <Input
              id="new-dt-cat"
              value={newDocTypeCategory}
              onChange={(e) => setNewDocTypeCategory(e.target.value)}
              placeholder="Compliance"
              required
            />
          </div>
          <label className="flex h-9 items-center gap-2 text-xs text-foreground">
            <Checkbox
              checked={newDocRequiresExpiry}
              onCheckedChange={(c) => setNewDocRequiresExpiry(c === true)}
            />
            Tracks expiry
          </label>
          <Button type="submit" disabled={busy}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Type
          </Button>
        </form>

        <div className="overflow-hidden rounded-[8px] border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Expiry Warning</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documentTypes.map((dt) => (
                <TableRow key={dt.id}>
                  <TableCell className="font-medium text-foreground">
                    {dt.name}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {dt.category}
                  </TableCell>
                  <TableCell className="font-mono-tabular text-xs text-muted-foreground">
                    {dt.requiresExpiration
                      ? `${dt.defaultExpiryWarningDays} days`
                      : "None"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-error"
                      aria-label={`Delete ${dt.name}`}
                      onClick={() => handleDeleteDocType(dt.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
