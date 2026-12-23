"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReportsData } from "@/services/reports.service";
import type { DocumentStatus } from "@/types/domain";

const DOCUMENT_STATUS_COLORS: Record<DocumentStatus, string> = {
  approved: "var(--success)",
  expiring_soon: "var(--warning)",
  pending_review: "var(--accent)",
  uploaded: "var(--accent)",
  missing: "var(--text-secondary)",
  rejected: "var(--error)",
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

const LEGEND_STYLE = {
  fontSize: "11px",
  color: "var(--text-secondary)",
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
    <div className="flex flex-col rounded-[8px] border border-border bg-surface p-4 print:break-inside-avoid">
      <div className="mb-3 flex flex-col gap-0.5">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
      <div className="h-60 w-full min-w-0">{children}</div>
    </div>
  );
}

export interface ReportsChartsProps {
  data: ReportsData;
}

export default function ReportsCharts({ data }: ReportsChartsProps) {
  const taskChartData = data.taskCompletion.byPriority.map((item) => ({
    label: item.label,
    completed: item.completed,
    open: Math.max(0, item.total - item.completed - item.overdue),
    overdue: item.overdue,
  }));

  return (
    <section
      aria-label="Analytics charts"
      className="flex flex-col gap-4"
    >
      {/* Row 1: Monthly Hiring Trends + Department Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard
            title="Monthly hiring trends"
            subtitle="New hires per month and cumulative workforce growth"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.monthlyHiringTrends}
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
                <Legend wrapperStyle={LEGEND_STYLE} />
                <Line
                  type="monotone"
                  dataKey="hires"
                  name="Monthly hires"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: "var(--accent)", strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: "var(--accent)" }}
                />
                <Line
                  type="monotone"
                  dataKey="cumulative"
                  name="Cumulative headcount"
                  stroke="var(--text-primary)"
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Department distribution"
            subtitle="Employee headcount across departments"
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
                  width={104}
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

      {/* Row 2: Onboarding Bottlenecks + Document Compliance Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard
            title="Onboarding bottlenecks"
            subtitle="Active employees and average days stuck per stage"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.onboardingBottlenecks}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--border)"
                  strokeDasharray="2 2"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--border)" }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={44}
                />
                <YAxis
                  allowDecimals={false}
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={LEGEND_STYLE} />
                <Bar
                  dataKey="count"
                  name="Employees in stage"
                  fill="var(--accent)"
                  radius={[4, 4, 0, 0]}
                  barSize={14}
                />
                <Bar
                  dataKey="avgDaysStuck"
                  name="Avg days stuck"
                  fill="var(--warning)"
                  radius={[4, 4, 0, 0]}
                  barSize={14}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <div className="lg:col-span-5">
          <ChartCard
            title="Document compliance breakdown"
            subtitle="Compliant vs non-compliant document statuses"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.documentCompliance.breakdown}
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
                  dataKey="label"
                  width={100}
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
                  {data.documentCompliance.breakdown.map((entry) => (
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
      </div>

      {/* Row 3: Leave Utilization by Type + Task Completion by Priority */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Leave utilization by type"
          subtitle="Allocated, used, and pending leave days"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.leaveUtilization.byLeaveType}
              margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                stroke="var(--border)"
                strokeDasharray="2 2"
                vertical={false}
              />
              <XAxis
                dataKey="leaveTypeName"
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
              <Legend wrapperStyle={LEGEND_STYLE} />
              <Bar
                dataKey="allocatedDays"
                name="Allocated days"
                fill="var(--text-secondary)"
                radius={[4, 4, 0, 0]}
                barSize={14}
              />
              <Bar
                dataKey="usedDays"
                name="Used days"
                fill="var(--accent)"
                radius={[4, 4, 0, 0]}
                barSize={14}
              />
              <Bar
                dataKey="pendingDays"
                name="Pending days"
                fill="var(--warning)"
                radius={[4, 4, 0, 0]}
                barSize={14}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Task completion by priority"
          subtitle="Completed, open, and overdue tasks per priority level"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={taskChartData}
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
              <Legend wrapperStyle={LEGEND_STYLE} />
              <Bar
                dataKey="completed"
                name="Completed"
                fill="var(--success)"
                radius={[4, 4, 0, 0]}
                barSize={16}
              />
              <Bar
                dataKey="open"
                name="In progress / To do"
                fill="var(--accent)"
                radius={[4, 4, 0, 0]}
                barSize={16}
              />
              <Bar
                dataKey="overdue"
                name="Overdue"
                fill="var(--error)"
                radius={[4, 4, 0, 0]}
                barSize={16}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </section>
  );
}
