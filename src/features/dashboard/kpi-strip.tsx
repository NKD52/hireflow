"use client";

import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import type { DashboardData, KpiMetric } from "@/services/dashboard.service";

interface KpiItemConfig {
  key: keyof DashboardData["kpis"];
  label: string;
  href: string;
  invertDeltaTone?: boolean;
}

const KPI_CONFIGS: KpiItemConfig[] = [
  {
    key: "totalEmployees",
    label: "Total employees",
    href: "/employees",
  },
  {
    key: "activeOnboarding",
    label: "Active onboarding",
    href: "/onboarding",
  },
  {
    key: "pendingDocumentReviews",
    label: "Pending document reviews",
    href: "/documents?status=pending_review",
    invertDeltaTone: true,
  },
  {
    key: "employeesOnLeave",
    label: "Employees on leave",
    href: "/employees?status=on_leave",
  },
];

function MiniSparkline({ values }: { values: number[] }) {
  if (values.length < 2) {
    return null;
  }

  const width = 64;
  const height = 22;
  const pad = 2;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const points = values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="shrink-0 overflow-visible text-accent"
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

function formatDeltaLabel(metric: KpiMetric): string {
  if (metric.deltaPercent === null) {
    return "New";
  }
  if (metric.deltaPercent === 0) {
    return "0%";
  }
  const sign = metric.deltaPercent > 0 ? "+" : "";
  return `${sign}${metric.deltaPercent}%`;
}

function getDeltaToneClass(
  deltaPercent: number | null,
  invertDeltaTone?: boolean,
): string {
  if (deltaPercent === null || deltaPercent === 0) {
    return "text-muted-foreground";
  }
  const isPositive = deltaPercent > 0;
  if (invertDeltaTone) {
    return isPositive ? "text-warning" : "text-success";
  }
  return isPositive ? "text-success" : "text-error";
}

export interface KpiStripProps {
  kpis: DashboardData["kpis"];
  isFetching?: boolean;
}

export function KpiStrip({ kpis, isFetching }: KpiStripProps) {
  return (
    <section
      aria-label="Key workforce metrics"
      className={cn(
        "grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x",
        isFetching && "opacity-75 transition-opacity",
      )}
    >
      {KPI_CONFIGS.map((item, idx) => {
        const metric = kpis[item.key];
        return (
          <Link
            key={item.key}
            href={item.href}
            className={cn(
              "group flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
              idx >= 2 && "sm:border-t sm:border-border lg:border-t-0",
              idx % 2 === 1 && "sm:border-l sm:border-border lg:border-l-0",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground group-hover:text-foreground">
                {item.label}
              </span>
              <span
                className={cn(
                  "tabular-nums text-xs font-medium",
                  getDeltaToneClass(metric.deltaPercent, item.invertDeltaTone),
                )}
              >
                {formatDeltaLabel(metric)}
              </span>
            </div>

            <div className="flex items-end justify-between gap-3">
              <span className="tabular-nums text-2xl font-semibold tracking-tight text-foreground">
                {metric.value.toLocaleString()}
              </span>
              <MiniSparkline values={metric.sparkline} />
            </div>

            <span className="tabular-nums text-[11px] text-muted-foreground">
              Prior period: {metric.previousValue.toLocaleString()}
            </span>
          </Link>
        );
      })}
    </section>
  );
}
