"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { KpiStrip } from "@/features/dashboard/kpi-strip";
import { OperationalPanels } from "@/features/dashboard/operational-panels";
import { ExploreFeaturesButton } from "@/features/tour/guided-tour";
import { cn } from "@/lib/utils/cn";
import type { DashboardData, DashboardRange } from "@/services/dashboard.service";
import type { OrgRole } from "@/types/domain";

const DashboardCharts = dynamic(
  () => import("@/features/dashboard/dashboard-charts"),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-[8px] lg:col-span-7" />
          <Skeleton className="h-72 rounded-[8px] lg:col-span-5" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-[8px]" />
          <Skeleton className="h-72 rounded-[8px]" />
          <Skeleton className="h-72 rounded-[8px]" />
        </div>
      </div>
    ),
  },
);

const RANGE_OPTIONS: { value: DashboardRange; label: string }[] = [
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
  { value: "90d", label: "90d" },
  { value: "12m", label: "12m" },
];

function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

async function fetchDashboard(range: DashboardRange): Promise<DashboardData> {
  const res = await fetch(`/api/dashboard?range=${range}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Failed to load dashboard metrics");
  }
  return res.json();
}

export interface DashboardViewProps {
  initialData: DashboardData;
  firstName: string;
  orgName: string;
  role: OrgRole;
}

export function DashboardView({
  initialData,
  firstName,
  orgName,
  role,
}: DashboardViewProps) {
  const [range, setRange] = React.useState<DashboardRange>(initialData.range);
  const [exporting, setExporting] = React.useState(false);
  const [greeting, setGreeting] = React.useState("Welcome back");
  const [dateLabel, setDateLabel] = React.useState(() =>
    format(new Date(initialData.generatedAt), "EEEE, MMMM d, yyyy"),
  );

  React.useEffect(() => {
    const now = new Date();
    setGreeting(getGreeting(now.getHours()));
    setDateLabel(format(now, "EEEE, MMMM d, yyyy"));
  }, []);

  const { data, isFetching } = useQuery<DashboardData>({
    queryKey: ["dashboard", range],
    queryFn: () => fetchDashboard(range),
    initialData: range === initialData.range ? initialData : undefined,
    placeholderData: (previousData) => previousData,
  });

  const activeData = data ?? initialData;

  async function handleExportCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await fetch(`/api/dashboard?range=${range}&format=csv`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Unable to export report right now");
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `hireflow-overview-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Overview report exported");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to export report",
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {greeting}, {firstName}
          </h1>
          <p className="tabular-nums text-sm text-muted-foreground">
            {dateLabel} - {orgName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Date range"
            className="inline-flex items-center rounded-[6px] border border-border bg-subtle p-0.5"
          >
            {RANGE_OPTIONS.map((option) => {
              const selected = option.value === range;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setRange(option.value)}
                  className={cn(
                    "tabular-nums rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    selected
                      ? "bg-surface text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <ExploreFeaturesButton />

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCsv}
            disabled={exporting}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exporting ? "Exporting..." : "Export report"}</span>
          </Button>
        </div>
      </header>

      {/* Unified 4-col hairline KPI strip */}
      <KpiStrip kpis={activeData.kpis} isFetching={isFetching} />

      {/* 5 Recharts visualizations */}
      <DashboardCharts data={activeData} />

      {/* 6 Operational panels */}
      <OperationalPanels data={activeData} role={role} />
    </div>
  );
}
