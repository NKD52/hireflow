"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  Building2,
  CalendarDays,
  CheckSquare,
  FileText,
  HelpCircle,
  LayoutDashboard,
  Moon,
  Search,
  Settings,
  Sun,
  Upload,
  UserPlus,
  Users,
  Workflow,
  Zap,
} from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { canAccessRoute, canPerformAction } from "@/lib/permissions/rbac";
import type { WorkspaceSearchResults } from "@/services/search.service";
import type { OrgRole } from "@/types/domain";

async function fetchSearchResults(
  query: string,
): Promise<WorkspaceSearchResults> {
  const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Search failed");
  }
  return res.json();
}

export interface CommandPaletteProps {
  role: OrgRole;
}

export function CommandPalette({ role }: CommandPaletteProps) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const { data: searchResults, isFetching } = useQuery<WorkspaceSearchResults>({
    queryKey: ["workspace-search", debouncedQuery],
    queryFn: () => fetchSearchResults(debouncedQuery),
    enabled: open && debouncedQuery.length > 0,
    staleTime: 15_000,
  });

  function navigate(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  function toggleTheme() {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
    setOpen(false);
  }

  const normalizedFilter = query.trim().toLowerCase();

  const quickActions = React.useMemo(() => {
    const items: {
      id: string;
      label: string;
      keywords: string;
      icon: React.ReactNode;
      onSelect: () => void;
    }[] = [];

    if (canPerformAction(role, "create_employee")) {
      items.push({
        id: "create-employee",
        label: "Create employee",
        keywords: "new add hire staff person",
        icon: <UserPlus className="text-muted-foreground" />,
        onSelect: () => navigate("/employees?action=new"),
      });
    }

    if (canPerformAction(role, "transition_onboarding")) {
      items.push({
        id: "start-onboarding",
        label: "Start onboarding",
        keywords: "new hire pipeline workflow",
        icon: <Workflow className="text-muted-foreground" />,
        onSelect: () => navigate("/onboarding?action=new"),
      });
    }

    items.push({
      id: "upload-document",
      label: "Upload document",
      keywords: "file compliance pdf id",
      icon: <Upload className="text-muted-foreground" />,
      onSelect: () => navigate("/documents?action=upload"),
    });

    if (canPerformAction(role, "create_employee")) {
      items.push({
        id: "create-task",
        label: "Create task",
        keywords: "todo hr checklist assign",
        icon: <CheckSquare className="text-muted-foreground" />,
        onSelect: () => navigate("/tasks?action=new"),
      });
    }

    items.push({
      id: "request-leave",
      label: "Request leave",
      keywords: "time off vacation sick wfh",
      icon: <CalendarDays className="text-muted-foreground" />,
      onSelect: () => navigate("/leave?action=new"),
    });

    items.push({
      id: "toggle-theme",
      label:
        resolvedTheme === "dark"
          ? "Switch to light mode"
          : "Switch to dark mode",
      keywords: "theme dark light appearance",
      icon:
        resolvedTheme === "dark" ? (
          <Sun className="text-muted-foreground" />
        ) : (
          <Moon className="text-muted-foreground" />
        ),
      onSelect: toggleTheme,
    });

    if (!normalizedFilter) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(normalizedFilter) ||
        item.keywords.includes(normalizedFilter),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, resolvedTheme, normalizedFilter]);

  const navItems = React.useMemo(() => {
    const all = [
      {
        label: "Overview",
        href: "/dashboard",
        icon: <LayoutDashboard className="text-muted-foreground" />,
      },
      {
        label: "Employees",
        href: "/employees",
        icon: <Users className="text-muted-foreground" />,
      },
      {
        label: "Onboarding",
        href: "/onboarding",
        icon: <Workflow className="text-muted-foreground" />,
      },
      {
        label: "Documents",
        href: "/documents",
        icon: <FileText className="text-muted-foreground" />,
      },
      {
        label: "Leave Management",
        href: "/leave",
        icon: <CalendarDays className="text-muted-foreground" />,
      },
      {
        label: "Tasks",
        href: "/tasks",
        icon: <CheckSquare className="text-muted-foreground" />,
      },
      {
        label: "Reports",
        href: "/reports",
        icon: <BarChart3 className="text-muted-foreground" />,
      },
      {
        label: "Activity Logs",
        href: "/activity",
        icon: <Activity className="text-muted-foreground" />,
      },
      {
        label: "Workflow Automations",
        href: "/settings/automations",
        icon: <Zap className="text-muted-foreground" />,
      },
      {
        label: "Settings",
        href: "/settings",
        icon: <Settings className="text-muted-foreground" />,
      },
      {
        label: "Help",
        href: "/help",
        icon: <HelpCircle className="text-muted-foreground" />,
      },
    ].filter((item) => canAccessRoute(role, item.href));

    if (!normalizedFilter) return all;
    return all.filter((item) =>
      item.label.toLowerCase().includes(normalizedFilter),
    );
  }, [role, normalizedFilter]);

  const hasLiveHits =
    (searchResults?.employees.length ?? 0) > 0 ||
    (searchResults?.departments.length ?? 0) > 0 ||
    (searchResults?.documents.length ?? 0) > 0 ||
    (searchResults?.tasks.length ?? 0) > 0;

  const hasAnyItem =
    hasLiveHits || quickActions.length > 0 || navItems.length > 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="max-w-xl overflow-hidden p-0"
        >
          <DialogTitle className="sr-only">Workspace command palette</DialogTitle>
          <Command
            shouldFilter={false}
            className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            <CommandInput
              placeholder="Search employees, departments, documents, tasks, or actions..."
              value={query}
              onValueChange={setQuery}
            />
            <CommandList>
              {!hasAnyItem && !isFetching ? (
                <CommandEmpty>No matching results found.</CommandEmpty>
              ) : null}

              {isFetching && debouncedQuery.length > 0 ? (
                <div className="px-3 py-2 text-xs text-muted-foreground">
                  Searching workspace...
                </div>
              ) : null}

              {searchResults && searchResults.employees.length > 0 ? (
                <CommandGroup heading="Employees">
                  {searchResults.employees.map((emp) => (
                    <CommandItem
                      key={emp.id}
                      value={`employee-${emp.id}`}
                      onSelect={() => navigate(`/employees/${emp.id}`)}
                    >
                      <Users className="text-muted-foreground" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {emp.fullName}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {emp.email}
                        </span>
                      </div>
                      <CommandShortcut className="tabular-nums">
                        {emp.employeeCode}
                      </CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}

              {searchResults && searchResults.departments.length > 0 ? (
                <CommandGroup heading="Departments">
                  {searchResults.departments.map((dept) => (
                    <CommandItem
                      key={dept.id}
                      value={`dept-${dept.id}`}
                      onSelect={() =>
                        navigate(`/employees?departmentId=${dept.id}`)
                      }
                    >
                      <Building2 className="text-muted-foreground" />
                      <span className="truncate">{dept.name}</span>
                      <CommandShortcut>{dept.code}</CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}

              {searchResults && searchResults.documents.length > 0 ? (
                <CommandGroup heading="Documents">
                  {searchResults.documents.map((doc) => (
                    <CommandItem
                      key={doc.id}
                      value={`doc-${doc.id}`}
                      onSelect={() =>
                        navigate(`/documents?employeeId=${doc.employeeId}`)
                      }
                    >
                      <FileText className="text-muted-foreground" />
                      <span className="truncate">{doc.title}</span>
                      <CommandShortcut>
                        {doc.status.replace(/_/g, " ")}
                      </CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}

              {searchResults && searchResults.tasks.length > 0 ? (
                <CommandGroup heading="Tasks">
                  {searchResults.tasks.map((task) => (
                    <CommandItem
                      key={task.id}
                      value={`task-${task.id}`}
                      onSelect={() =>
                        navigate(
                          task.employeeId
                            ? `/employees/${task.employeeId}`
                            : "/onboarding",
                        )
                      }
                    >
                      <CheckSquare className="text-muted-foreground" />
                      <span className="truncate">{task.title}</span>
                      <CommandShortcut>
                        {task.status.replace(/_/g, " ")}
                      </CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}

              {hasLiveHits &&
              (quickActions.length > 0 || navItems.length > 0) ? (
                <CommandSeparator />
              ) : null}

              {quickActions.length > 0 ? (
                <CommandGroup heading="Quick actions">
                  {quickActions.map((action) => (
                    <CommandItem
                      key={action.id}
                      value={action.id}
                      onSelect={action.onSelect}
                    >
                      {action.icon}
                      <span>{action.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}

              {navItems.length > 0 ? (
                <CommandGroup heading="Navigation">
                  {navItems.map((item) => (
                    <CommandItem
                      key={item.href}
                      value={`nav-${item.href}`}
                      onSelect={() => navigate(item.href)}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
