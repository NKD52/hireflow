"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardData } from "@/services/dashboard.service";
import type { DocumentStatus } from "@/types/domain";

const DOCUMENT_STATUS_COLORS: Record<DocumentStatus, string> = {
  approved: "var(--success)",
  pending_review: "var(--accent)",
  uploaded: "var(--accent)",
  missing: "var(--text-secondary)",
  rejected: "var(--error)",
  expiring_soon: "var(--warning)",
  expired: "var(--error)",
};

const TOOLTIP_STYLE = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: "6px",
  fontSize: "12px",
  color: "var(--text-primary)",
  boxShadow: "none",
};

const AXIS_TICK = {
  fontSize: 11,
  fill: "var(--text-secondary)",
};

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-[8px] border border-border bg-surface p-4">
      <div className="mb-3 flex flex-col gap-0.5">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
      <div className="h-56 w-full min-w-0">{children}</div>
    </div>
  );
}

export interface DashboardChartsProps {
  data: DashboardData;
}

export default function DashboardCharts({ data }: DashboardChartsProps) {
  return (
    <section
      aria-label="Workforce analytics charts"
      className="flex flex-col gap-4"
    >
      {/* Top row: Headcount growth (wide) + Department distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard
            title="Headcount growth"
            subtitle="Active workforce over selected period"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.growthSeries}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="2 2"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={{ stroke: "var(--border)" }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line
                  type="monotone"
                  dataKey="count"
                  name="Employees"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: "var(--accent)", strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: "var(--accent)" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Department distribution"
            subtitle="Active headcount by department"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.departmentDistribution}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="2 2"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={{ stroke: "var(--border)" }}
                />
                <YAxis
                  type="category"
                  dataKey="department"
                  width={96}
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar
                  dataKey="count"
                  name="Employees"
                  fill="var(--text-primary)"
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>

      {/* Bottom row: Onboarding funnel + Leave trends + Document breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Onboarding funnel"
          subtitle="Employees across onboarding stages"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.onboardingFunnel}
              layout="vertical"
              margin={{ top: 4, right: 12, left: 4, bottom: 0 }}
            >
              <CartesianGrid
                stroke="var(--border)"
                strokeDasharray="2 2"
                horizontal={false}
              />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={112}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar
                dataKey="count"
                name="Records"
                fill="var(--accent)"
                radius={[0, 4, 4, 0]}
                barSize={12}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Leave trends"
          subtitle="Leave requests and working days"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.leaveTrends}
              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                stroke="var(--border)"
                strokeDasharray="2 2"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
              />
              <YAxis
                allowDecimals={false}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar
                dataKey="requests"
                name="Requests"
                fill="var(--accent)"
                radius={[4, 4, 0, 0]}
                barSize={14}
              />
              <Bar
                dataKey="days"
                name="Working days"
                fill="var(--text-secondary)"
                radius={[4, 4, 0, 0]}
                barSize={14}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Document status breakdown"
          subtitle="Compliance distribution across files"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.documentBreakdown}
              layout="vertical"
              margin={{ top: 4, right: 12, left: 4, bottom: 0 }}
            >
              <CartesianGrid
                stroke="var(--border)"
                strokeDasharray="2 2"
                horizontal={false}
              />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={92}
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar
                dataKey="count"
                name="Documents"
                radius={[0, 4, 4, 0]}
                barSize={14}
              >
                {data.documentBreakdown.map((entry) => (
                  <Cell
                    key={entry.status}
                    fill={DOCUMENT_STATUS_COLORS[entry.status]}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </section>
  );
}
