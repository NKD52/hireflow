"use client";

import * as React from "react";
import {
  BookmarkCheck,
  Columns3,
  Download,
  RotateCcw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { EmploymentStatus, EmploymentType } from "@/types/domain";

export interface EmployeeFiltersState {
  search: string;
  departmentId: string;
  status: string;
  employmentType: string;
  showArchived: boolean;
}

export interface ColumnVisibilityOption {
  id: string;
  label: string;
  visible: boolean;
}

export interface EmployeeFiltersProps {
  filters: EmployeeFiltersState;
  departments: Array<{ id: string; name: string; code: string }>;
  columns: ColumnVisibilityOption[];
  onFilterChange: (patch: Partial<EmployeeFiltersState>) => void;
  onToggleColumn: (columnId: string, visible: boolean) => void;
  onClearFilters: () => void;
  onSavePreferences?: () => void;
  savingPreferences?: boolean;
  exportHref: string;
  canManage: boolean;
}

const STATUS_OPTIONS: Array<{ value: EmploymentStatus; label: string }> = [
  { value: "onboarding", label: "Onboarding" },
  { value: "active", label: "Active" },
  { value: "on_leave", label: "On leave" },
  { value: "inactive", label: "Inactive" },
  { value: "archived", label: "Archived" },
];

const TYPE_OPTIONS: Array<{ value: EmploymentType; label: string }> = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "intern", label: "Intern" },
];

export function EmployeeFilters({
  filters,
  departments,
  columns,
  onFilterChange,
  onToggleColumn,
  onClearFilters,
  onSavePreferences,
  savingPreferences = false,
  exportHref,
  canManage,
}: EmployeeFiltersProps) {
  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.departmentId ||
      filters.status ||
      filters.employmentType ||
      filters.showArchived,
  );

  return (
    <div className="flex flex-col gap-3 rounded-[8px] border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(e) => onFilterChange({ search: e.target.value })}
            placeholder="Search name, email, Employee ID, or location..."
            className="pl-8"
            aria-label="Search employees"
          />
        </div>

        <div className="w-[175px]">
          <Select
            value={filters.departmentId || "__all__"}
            onValueChange={(value) =>
              onFilterChange({ departmentId: value === "__all__" ? "" : value })
            }
          >
            <SelectTrigger aria-label="Filter by department">
              <SelectValue placeholder="All departments" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All departments</SelectItem>
              {departments.map((dept) => (
                <SelectItem key={dept.id} value={dept.id}>
                  {dept.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-[155px]">
          <Select
            value={filters.status || "__all__"}
            onValueChange={(value) =>
              onFilterChange({ status: value === "__all__" ? "" : value })
            }
          >
            <SelectTrigger aria-label="Filter by status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All statuses</SelectItem>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-[155px]">
          <Select
            value={filters.employmentType || "__all__"}
            onValueChange={(value) =>
              onFilterChange({
                employmentType: value === "__all__" ? "" : value,
              })
            }
          >
            <SelectTrigger aria-label="Filter by employment type">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All types</SelectItem>
              {TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Checkbox
              id="show-archived-employees"
              checked={filters.showArchived}
              onCheckedChange={(checked) =>
                onFilterChange({ showArchived: checked === true })
              }
            />
            <Label
              htmlFor="show-archived-employees"
              className="cursor-pointer text-xs font-medium text-muted-foreground"
            >
              Show archived
            </Label>
          </div>

          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && onSavePreferences ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingPreferences}
              onClick={onSavePreferences}
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              {savingPreferences ? "Saving..." : "Save view"}
            </Button>
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                <Columns3 className="h-3.5 w-3.5" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {columns.map((col) => (
                <DropdownMenuCheckboxItem
                  key={col.id}
                  checked={col.visible}
                  onCheckedChange={(checked) =>
                    onToggleColumn(col.id, checked === true)
                  }
                >
                  {col.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {canManage ? (
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={exportHref} download>
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </a>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
