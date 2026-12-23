"use client";

import * as React from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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

interface OrgTaxonomyPanelProps {
  mode: "departments" | "positions";
  departments: SettingsOverview["departments"];
  positions: SettingsOverview["positions"];
  onMutated: () => Promise<void>;
}

export function OrgTaxonomyPanel({
  mode,
  departments,
  positions,
  onMutated,
}: OrgTaxonomyPanelProps) {
  // Department form state
  const [deptName, setDeptName] = React.useState("");
  const [deptCode, setDeptCode] = React.useState("");

  // Position form state
  const [posTitle, setPosTitle] = React.useState("");
  const [posDeptId, setPosDeptId] = React.useState(departments[0]?.id ?? "");
  const [posLevel, setPosLevel] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const deptMap = React.useMemo(
    () => new Map(departments.map((d) => [d.id, d.name])),
    [departments],
  );

  async function handleAddDepartment(e: React.FormEvent) {
    e.preventDefault();
    if (!deptName.trim() || !deptCode.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/settings/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: deptName.trim(), code: deptCode.trim() }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to create department");
      }
      toast.success(`Department "${deptName.trim()}" added`);
      setDeptName("");
      setDeptCode("");
      await onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDepartment(id: string) {
    try {
      const res = await fetch("/api/settings/departments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to delete department");
      }
      toast.success("Department removed");
      await onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleAddPosition(e: React.FormEvent) {
    e.preventDefault();
    if (!posTitle.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/settings/positions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: posTitle.trim(),
          departmentId: posDeptId || null,
          level: posLevel.trim() || null,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "Failed to create position");
      }
      toast.success(`Position "${posTitle.trim()}" added`);
      setPosTitle("");
      setPosLevel("");
      await onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeletePosition(id: string) {
    try {
      const res = await fetch("/api/settings/positions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Failed to delete position");
      }
      toast.success("Position removed");
      await onMutated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  if (mode === "departments") {
    return (
      <div className="space-y-4">
        <form
          onSubmit={handleAddDepartment}
          className="grid grid-cols-1 gap-3 rounded-[8px] border border-border bg-surface p-4 sm:grid-cols-[1fr_160px_auto] sm:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="new-dept-name">Department Name</Label>
            <Input
              id="new-dept-name"
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="e.g., Security Engineering"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-dept-code">Code</Label>
            <Input
              id="new-dept-code"
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
              placeholder="e.g., SEC"
              required
            />
          </div>
          <Button type="submit" disabled={submitting}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Department
          </Button>
        </form>

        <div className="overflow-hidden rounded-[8px] border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Code</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {departments.map((dept) => (
                <TableRow key={dept.id}>
                  <TableCell className="font-medium text-foreground">
                    {dept.name}
                  </TableCell>
                  <TableCell className="font-mono-tabular text-xs text-muted-foreground">
                    {dept.code}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-error"
                      aria-label={`Delete ${dept.name}`}
                      onClick={() => handleDeleteDepartment(dept.id)}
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
    );
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleAddPosition}
        className="grid grid-cols-1 gap-3 rounded-[8px] border border-border bg-surface p-4 sm:grid-cols-[1fr_200px_140px_auto] sm:items-end"
      >
        <div className="space-y-1.5">
          <Label htmlFor="new-pos-title">Job Position Title</Label>
          <Input
            id="new-pos-title"
            value={posTitle}
            onChange={(e) => setPosTitle(e.target.value)}
            placeholder="e.g., Staff Frontend Engineer"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="new-pos-dept">Department</Label>
          <select
            id="new-pos-dept"
            value={posDeptId}
            onChange={(e) => setPosDeptId(e.target.value)}
            className="flex h-9 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-foreground"
          >
            <option value="">Unassigned</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="new-pos-level">Level</Label>
          <Input
            id="new-pos-level"
            value={posLevel}
            onChange={(e) => setPosLevel(e.target.value)}
            placeholder="e.g., L5"
          />
        </div>
        <Button type="submit" disabled={submitting}>
          <Plus className="mr-1.5 h-4 w-4" />
          Add Position
        </Button>
      </form>

      <div className="overflow-hidden rounded-[8px] border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Level</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {positions.map((pos) => (
              <TableRow key={pos.id}>
                <TableCell className="font-medium text-foreground">
                  {pos.title}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {pos.departmentId ? (deptMap.get(pos.departmentId) ?? "-") : "-"}
                </TableCell>
                <TableCell className="font-mono-tabular text-xs text-muted-foreground">
                  {pos.level ?? "-"}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-error"
                    aria-label={`Delete ${pos.title}`}
                    onClick={() => handleDeletePosition(pos.id)}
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
  );
}
