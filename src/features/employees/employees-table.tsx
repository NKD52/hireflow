"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileUp,
  MoreHorizontal,
  Pencil,
  PlayCircle,
  Plus,
  RotateCcw,
  UserMinus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AvatarSquare } from "@/components/shared/avatar-square";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import {
  StatusIndicator,
  type StatusTone,
} from "@/components/shared/status-indicator";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmployeeEditDialog,
  type EditableEmployeeData,
} from "@/features/employees/employee-edit-dialog";
import {
  EmployeeFilters,
  type ColumnVisibilityOption,
  type EmployeeFiltersState,
} from "@/features/employees/employee-filters";
import { EmployeeWizard } from "@/features/employees/employee-wizard";
import { formatShortDate } from "@/lib/utils/dates";
import type { EmployeeSortColumn } from "@/lib/validations/employee";
import type {
  EmployeeDirectoryRow,
  EmployeeFormOptions,
  EmployeeListResponse,
} from "@/services/employee.service";
import type {
  EmploymentStatus,
  EmploymentType,
  OrgRole,
} from "@/types/domain";

const STATUS_META: Record<EmploymentStatus, { label: string; tone: StatusTone }> = {
  active: { label: "Active", tone: "success" },
  onboarding: { label: "Onboarding", tone: "accent" },
  on_leave: { label: "On leave", tone: "warning" },
  inactive: { label: "Inactive", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
};

const TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  intern: "Intern",
};

const TOGGLEABLE_COLUMNS: Array<{ id: string; label: string }> = [
  { id: "employeeCode", label: "Employee ID" },
  { id: "email", label: "Email" },
  { id: "department", label: "Department" },
  { id: "designation", label: "Designation" },
  { id: "employmentType", label: "Type" },
  { id: "location", label: "Location" },
  { id: "joiningDate", label: "Joining date" },
  { id: "employmentStatus", label: "Status" },
  { id: "onboarding", label: "Onboarding" },
];

export interface EmployeesTableProps {
  initialData: EmployeeListResponse;
  options: EmployeeFormOptions;
  role: OrgRole;
  initialParams: {
    page: number;
    pageSize: number;
    search: string;
    departmentId: string;
    status: string;
    employmentType: string;
    showArchived: boolean;
    sortBy: EmployeeSortColumn;
    sortDir: "asc" | "desc";
  };
  openNewWizardInitially?: boolean;
}

export function EmployeesTable({
  initialData,
  options,
  role,
  initialParams,
  openNewWizardInitially = false,
}: EmployeesTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const canManage = role === "admin" || role === "hr_manager";

  const [data, setData] = React.useState<EmployeeListResponse>(initialData);
  const [loading, setLoading] = React.useState(false);

  const [filters, setFilters] = React.useState<EmployeeFiltersState>({
    search: initialParams.search,
    departmentId: initialParams.departmentId,
    status: initialParams.status,
    employmentType: initialParams.employmentType,
    showArchived: initialParams.showArchived,
  });
  const [debouncedSearch, setDebouncedSearch] = React.useState(
    initialParams.search,
  );
  const [page, setPage] = React.useState(initialParams.page);
  const [pageSize, setPageSize] = React.useState(initialParams.pageSize);
  const [sortBy, setSortBy] = React.useState<EmployeeSortColumn>(
    initialParams.sortBy,
  );
  const [sortDir, setSortDir] = React.useState<"asc" | "desc">(
    initialParams.sortDir,
  );

  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [wizardOpen, setWizardOpen] = React.useState(
    openNewWizardInitially && canManage,
  );
  const [editTarget, setEditTarget] =
    React.useState<EditableEmployeeData | null>(null);
  const [savingPrefs, setSavingPrefs] = React.useState(false);

  const [confirmState, setConfirmState] = React.useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    destructive: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // React to ?action=new navigation while already mounted
  React.useEffect(() => {
    if (canManage && searchParams.get("action") === "new") {
      setWizardOpen(true);
    }
  }, [canManage, searchParams]);

  // Debounce search input
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search);
    }, 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const queryString = React.useMemo(() => {
    const sp = new URLSearchParams();
    if (page > 1) sp.set("page", String(page));
    if (pageSize !== 20) sp.set("pageSize", String(pageSize));
    if (debouncedSearch.trim()) sp.set("search", debouncedSearch.trim());
    if (filters.departmentId) sp.set("departmentId", filters.departmentId);
    if (filters.status) sp.set("status", filters.status);
    if (filters.employmentType) sp.set("employmentType", filters.employmentType);
    if (filters.showArchived) sp.set("showArchived", "true");
    if (sortBy !== "created_at") sp.set("sortBy", sortBy);
    if (sortDir !== "desc") sp.set("sortDir", sortDir);
    return sp.toString();
  }, [
    page,
    pageSize,
    debouncedSearch,
    filters.departmentId,
    filters.status,
    filters.employmentType,
    filters.showArchived,
    sortBy,
    sortDir,
  ]);

  const isFirstRender = React.useRef(true);

  const fetchEmployees = React.useCallback(async () => {
    setLoading(true);
    try {
      const url = queryString
        ? `/api/employees?${queryString}`
        : "/api/employees";
      const res = await fetch(url);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message ?? "Failed to load employees");
      }
      const next: EmployeeListResponse = await res.json();
      setData(next);
      setRowSelection({});
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  // Sync URL & fetch when query changes (skip initial mount since SSR data is fresh)
  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;
    router.replace(targetUrl, { scroll: false });
    void fetchEmployees();
  }, [queryString, pathname, router, fetchEmployees]);

  function handleFilterChange(patch: Partial<EmployeeFiltersState>) {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }

  function handleClearFilters() {
    setFilters({
      search: "",
      departmentId: "",
      status: "",
      employmentType: "",
      showArchived: false,
    });
    setDebouncedSearch("");
    setPage(1);
  }

  function handleSort(column: EmployeeSortColumn) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDir("asc");
    }
    setPage(1);
  }

  async function handleSavePreferences() {
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentId: filters.departmentId || null,
          status: filters.status || null,
          employmentType: filters.employmentType || null,
          showArchived: filters.showArchived,
          pageSize,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message ?? "Failed to save view");
      }
      toast.success("Default directory view saved");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleArchiveSingle(emp: EmployeeDirectoryRow) {
    const res = await fetch(`/api/employees/${emp.id}`, { method: "DELETE" });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      toast.error(err?.error?.message ?? "Failed to archive employee");
      return;
    }
    toast.success(`${emp.fullName} archived`);
    await fetchEmployees();
  }

  async function handleRestoreSingle(emp: EmployeeDirectoryRow) {
    const res = await fetch(`/api/employees/${emp.id}/restore`, {
      method: "POST",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      toast.error(err?.error?.message ?? "Failed to restore employee");
      return;
    }
    toast.success(`${emp.fullName} restored`);
    await fetchEmployees();
  }

  async function handleMarkInactive(emp: EmployeeDirectoryRow) {
    const res = await fetch(`/api/employees/${emp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employmentStatus: "inactive" }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      toast.error(err?.error?.message ?? "Failed to update status");
      return;
    }
    toast.success(`${emp.fullName} marked inactive`);
    await fetchEmployees();
  }

  async function runBulkAction(
    action: "archive" | "mark_active" | "mark_inactive",
    ids: string[],
  ) {
    const res = await fetch("/api/employees/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, employeeIds: ids }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      toast.error(body?.error?.message ?? "Bulk action failed");
      return;
    }
    toast.success(`Updated ${body.affectedCount ?? ids.length} employee(s)`);
    setRowSelection({});
    await fetchEmployees();
  }

  function renderSortIcon(col: EmployeeSortColumn) {
    if (sortBy !== col) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground/60" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-accent" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-accent" />
    );
  }

  const columns = React.useMemo<ColumnDef<EmployeeDirectoryRow>[]>(
    () => [
      {
        id: "select",
        enableHiding: false,
        header: ({ table }) => (
          <Checkbox
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && "indeterminate")
            }
            onCheckedChange={(value) =>
              table.toggleAllPageRowsSelected(value === true)
            }
            aria-label="Select all employees on page"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(value === true)}
            aria-label={`Select ${row.original.fullName}`}
          />
        ),
      },
      {
        id: "employeeCode",
        accessorKey: "employeeCode",
        header: () => (
          <button
            type="button"
            onClick={() => handleSort("employee_code")}
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Employee ID
            {renderSortIcon("employee_code")}
          </button>
        ),
        cell: ({ row }) => (
          <span className="font-mono-tabular text-xs font-medium text-muted-foreground">
            {row.original.employeeCode}
          </span>
        ),
      },
      {
        id: "fullName",
        enableHiding: false,
        accessorKey: "fullName",
        header: () => (
          <button
            type="button"
            onClick={() => handleSort("full_name")}
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Name
            {renderSortIcon("full_name")}
          </button>
        ),
        cell: ({ row }) => (
          <Link
            href={`/employees/${row.original.id}`}
            className="group flex items-center gap-2.5 min-w-[170px]"
          >
            <AvatarSquare name={row.original.fullName} size="sm" />
            <span className="truncate font-medium text-foreground group-hover:text-accent">
              {row.original.fullName}
            </span>
          </Link>
        ),
      },
      {
        id: "email",
        accessorKey: "email",
        header: () => (
          <button
            type="button"
            onClick={() => handleSort("email")}
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Email
            {renderSortIcon("email")}
          </button>
        ),
        cell: ({ row }) => (
          <span className="block max-w-[210px] truncate text-xs text-muted-foreground">
            {row.original.email}
          </span>
        ),
      },
      {
        id: "department",
        header: "Department",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-foreground">
            {row.original.department?.name ?? "-"}
          </span>
        ),
      },
      {
        id: "designation",
        header: "Designation",
        cell: ({ row }) => (
          <span className="block max-w-[170px] truncate text-xs text-muted-foreground">
            {row.original.position?.title ?? "-"}
          </span>
        ),
      },
      {
        id: "employmentType",
        header: "Type",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {TYPE_LABELS[row.original.employmentType] ??
              row.original.employmentType}
          </span>
        ),
      },
      {
        id: "location",
        header: "Location",
        cell: ({ row }) => {
          const loc =
            row.original.officeLocation ||
            [row.original.city, row.original.country]
              .filter(Boolean)
              .join(", ") ||
            "-";
          return (
            <span className="block max-w-[150px] truncate text-xs text-muted-foreground">
              {loc}
            </span>
          );
        },
      },
      {
        id: "joiningDate",
        accessorKey: "joiningDate",
        header: () => (
          <button
            type="button"
            onClick={() => handleSort("joining_date")}
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Joining date
            {renderSortIcon("joining_date")}
          </button>
        ),
        cell: ({ row }) => (
          <span className="tabular-nums whitespace-nowrap text-xs text-muted-foreground">
            {formatShortDate(row.original.joiningDate)}
          </span>
        ),
      },
      {
        id: "employmentStatus",
        accessorKey: "employmentStatus",
        header: () => (
          <button
            type="button"
            onClick={() => handleSort("employment_status")}
            className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Status
            {renderSortIcon("employment_status")}
          </button>
        ),
        cell: ({ row }) => {
          const meta = STATUS_META[row.original.employmentStatus] ?? {
            label: row.original.employmentStatus,
            tone: "neutral" as StatusTone,
          };
          return <StatusIndicator tone={meta.tone} label={meta.label} />;
        },
      },
      {
        id: "onboarding",
        header: "Onboarding",
        cell: ({ row }) => {
          const ob = row.original.onboarding;
          if (!ob) {
            return <span className="text-xs text-muted-foreground">-</span>;
          }
          const pct = Math.min(100, Math.max(0, ob.progressPercentage));
          return (
            <div className="flex items-center gap-2 min-w-[105px]">
              <div className="h-1.5 w-16 overflow-hidden rounded-[2px] bg-subtle">
                <div
                  className={
                    pct >= 100
                      ? "h-full bg-success"
                      : "h-full bg-accent"
                  }
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="tabular-nums text-xs font-medium text-foreground">
                {pct}%
              </span>
            </div>
          );
        },
      },
      {
        id: "actions",
        enableHiding: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const emp = row.original;
          const isArchived =
            Boolean(emp.deletedAt) || emp.employmentStatus === "archived";

          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  aria-label={`Actions for ${emp.fullName}`}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={`/employees/${emp.id}`}>
                    <Eye className="h-4 w-4" />
                    View profile
                  </Link>
                </DropdownMenuItem>
                {canManage ? (
                  <DropdownMenuItem
                    onClick={() =>
                      setEditTarget({
                        id: emp.id,
                        employeeCode: emp.employeeCode,
                        firstName: emp.firstName,
                        lastName: emp.lastName,
                        email: emp.email,
                        phone: emp.phone,
                        city: emp.city,
                        country: emp.country,
                        officeLocation: emp.officeLocation,
                        departmentId: emp.department?.id ?? null,
                        positionId: emp.position?.id ?? null,
                        managerId: emp.managerId,
                        employmentType: emp.employmentType,
                        workArrangement: emp.workArrangement,
                        joiningDate: emp.joiningDate,
                        employmentStatus: emp.employmentStatus,
                      })
                    }
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem asChild>
                  <Link href={`/onboarding?employeeId=${emp.id}`}>
                    <PlayCircle className="h-4 w-4" />
                    {emp.onboarding ? "View onboarding" : "Start onboarding"}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`/documents?employeeId=${emp.id}`}>
                    <FileUp className="h-4 w-4" />
                    Upload document
                  </Link>
                </DropdownMenuItem>
                {canManage ? (
                  <>
                    <DropdownMenuSeparator />
                    {!isArchived && emp.employmentStatus !== "inactive" ? (
                      <DropdownMenuItem
                        onClick={() => handleMarkInactive(emp)}
                      >
                        <UserMinus className="h-4 w-4" />
                        Mark inactive
                      </DropdownMenuItem>
                    ) : null}
                    {isArchived ? (
                      <DropdownMenuItem
                        onClick={() => handleRestoreSingle(emp)}
                      >
                        <RotateCcw className="h-4 w-4" />
                        Restore
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        destructive
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: `Archive ${emp.fullName}?`,
                            description:
                              "Archived employees are hidden from active rosters and can be restored anytime.",
                            confirmLabel: "Archive",
                            destructive: true,
                            onConfirm: async () => {
                              await handleArchiveSingle(emp);
                              setConfirmState(null);
                            },
                          })
                        }
                      >
                        <Archive className="h-4 w-4" />
                        Archive
                      </DropdownMenuItem>
                    )}
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canManage, sortBy, sortDir],
  );

  const table = useReactTable({
    data: data.data,
    columns,
    getRowId: (row) => row.id,
    state: {
      columnVisibility,
      rowSelection,
    },
    enableRowSelection: canManage,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
  });

  const selectedIds = Object.keys(rowSelection).filter(
    (key) => rowSelection[key],
  );

  const columnOptions: ColumnVisibilityOption[] = TOGGLEABLE_COLUMNS.map(
    (col) => ({
      id: col.id,
      label: col.label,
      visible: columnVisibility[col.id] !== false,
    }),
  );

  const exportHref = queryString
    ? `/api/employees/export?${queryString}`
    : "/api/employees/export";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Employee Directory
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            <span className="tabular-nums font-medium text-foreground">
              {data.pagination.total}
            </span>{" "}
            {data.pagination.total === 1 ? "employee" : "employees"} in this
            workspace
          </p>
        </div>

        {canManage ? (
          <Button type="button" onClick={() => setWizardOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        ) : null}
      </div>

      <EmployeeFilters
        filters={filters}
        departments={options.departments}
        columns={columnOptions}
        onFilterChange={handleFilterChange}
        onToggleColumn={(id, visible) =>
          setColumnVisibility((prev) => ({ ...prev, [id]: visible }))
        }
        onClearFilters={handleClearFilters}
        onSavePreferences={handleSavePreferences}
        savingPreferences={savingPrefs}
        exportHref={exportHref}
        canManage={canManage}
      />

      {canManage && selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-accent/40 bg-subtle px-3.5 py-2 text-xs">
          <span className="font-medium text-foreground">
            <span className="tabular-nums">{selectedIds.length}</span> selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setConfirmState({
                  open: true,
                  title: `Mark ${selectedIds.length} employee(s) active?`,
                  description:
                    "Selected employees will be marked active and restored if archived.",
                  confirmLabel: "Mark Active",
                  destructive: false,
                  onConfirm: async () => {
                    await runBulkAction("mark_active", selectedIds);
                    setConfirmState(null);
                  },
                })
              }
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark Active
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setConfirmState({
                  open: true,
                  title: `Mark ${selectedIds.length} employee(s) inactive?`,
                  description:
                    "Selected employees will be marked inactive in the directory.",
                  confirmLabel: "Mark Inactive",
                  destructive: false,
                  onConfirm: async () => {
                    await runBulkAction("mark_inactive", selectedIds);
                    setConfirmState(null);
                  },
                })
              }
            >
              <UserMinus className="h-3.5 w-3.5" />
              Mark Inactive
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() =>
                setConfirmState({
                  open: true,
                  title: `Archive ${selectedIds.length} employee(s)?`,
                  description:
                    "Archived employees are hidden from active views but remain restorable at any time.",
                  confirmLabel: "Archive Selected",
                  destructive: true,
                  onConfirm: async () => {
                    await runBulkAction("archive", selectedIds);
                    setConfirmState(null);
                  },
                })
              }
            >
              <Archive className="h-3.5 w-3.5" />
              Archive
            </Button>
          </div>
        </div>
      ) : null}

      {data.data.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="No employees match your filters"
          description="Try clearing search or filter criteria, or add a new employee to the workspace."
          action={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
              {canManage ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setWizardOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                  Add Employee
                </Button>
              ) : null}
            </>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-[8px] border border-border bg-surface">
          <div className="max-h-[calc(100vh-310px)] w-full overflow-auto">
            <table className="w-full border-collapse text-sm text-foreground">
              <thead className="sticky top-0 z-10 border-b border-border bg-subtle">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <th
                        key={header.id}
                        className="h-10 whitespace-nowrap px-3 text-left align-middle text-xs font-medium text-muted-foreground"
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody
                className={
                  loading
                    ? "opacity-60 transition-opacity"
                    : "[&_tr:last-child]:border-b-0"
                }
              >
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    className="border-b border-border transition-colors hover:bg-subtle/50 data-[state=selected]:bg-subtle"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-3 py-2.5 align-middle text-sm text-foreground"
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-subtle/40 px-4 py-2.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>Rows per page</span>
              <div className="w-[74px]">
                <Select
                  value={String(pageSize)}
                  onValueChange={(val) => {
                    setPageSize(Number(val));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="20">20</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="tabular-nums">
                Page {data.pagination.page} of {data.pagination.totalPages} (
                {data.pagination.total} total)
              </span>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-2"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-2"
                  disabled={page >= data.pagination.totalPages || loading}
                  onClick={() =>
                    setPage((p) => Math.min(data.pagination.totalPages, p + 1))
                  }
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {canManage ? (
        <EmployeeWizard
          open={wizardOpen}
          onOpenChange={(nextOpen) => {
            setWizardOpen(nextOpen);
            if (!nextOpen && searchParams.get("action") === "new") {
              const sp = new URLSearchParams(searchParams.toString());
              sp.delete("action");
              const qs = sp.toString();
              router.replace(qs ? `${pathname}?${qs}` : pathname, {
                scroll: false,
              });
            }
          }}
          options={options}
          onCreated={() => void fetchEmployees()}
        />
      ) : null}

      <EmployeeEditDialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        employee={editTarget}
        role={role}
        options={options}
        onUpdated={() => void fetchEmployees()}
      />

      {confirmState ? (
        <ConfirmDialog
          open={confirmState.open}
          onOpenChange={(open) => {
            if (!open) setConfirmState(null);
          }}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          onConfirm={confirmState.onConfirm}
        />
      ) : null}
    </div>
  );
}
