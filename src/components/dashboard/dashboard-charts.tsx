"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// A restrained, colour-blind-safe categorical palette. Reused across every
// chart so the same concept keeps the same colour throughout the app.
const SERIES = {
  present: "var(--chart-present)",
  absent: "var(--chart-absent)",
};

const CATEGORICAL = [
  "oklch(0.62 0.14 250)",
  "oklch(0.68 0.13 165)",
  "oklch(0.72 0.14 85)",
  "oklch(0.63 0.16 25)",
  "oklch(0.60 0.13 310)",
  "oklch(0.66 0.10 200)",
];

const axisProps = {
  stroke: "var(--muted-foreground)",
  fontSize: 11,
  tickLine: false,
  axisLine: false,
};

function ChartTooltip() {
  return (
    <Tooltip
      cursor={{ fill: "var(--muted)", opacity: 0.4 }}
      contentStyle={{
        background: "var(--popover)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        fontSize: 12,
        color: "var(--popover-foreground)",
      }}
    />
  );
}

export function AttendanceTrendChart({ data }: { data: { date: string; present: number; absent: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="presentFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SERIES.present} stopOpacity={0.35} />
            <stop offset="100%" stopColor={SERIES.present} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="date" {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <ChartTooltip />
        <Area type="monotone" dataKey="present" name="Present" stroke={SERIES.present} strokeWidth={2} fill="url(#presentFill)" />
        <Area type="monotone" dataKey="absent" name="Absent" stroke={SERIES.absent} strokeWidth={2} fill="transparent" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function DepartmentDistributionChart({ data }: { data: { name: string; count: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="name" {...axisProps} interval={0} angle={-15} textAnchor="end" height={50} />
        <YAxis allowDecimals={false} {...axisProps} />
        <ChartTooltip />
        <Bar dataKey="count" name="Employees" radius={[6, 6, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={i} fill={CATEGORICAL[i % CATEGORICAL.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LeaveDistributionChart({ data }: { data: { name: string; days: number }[] }) {
  if (data.length === 0) {
    return <p className="py-14 text-center text-sm text-muted-foreground">No approved leave this month.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie data={data} dataKey="days" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2} strokeWidth={0}>
          {data.map((_, i) => (
            <Cell key={i} fill={CATEGORICAL[i % CATEGORICAL.length]} />
          ))}
        </Pie>
        <ChartTooltip />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: item.color }} />
          <span className="text-xs text-muted-foreground">{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export const CATEGORICAL_COLORS = CATEGORICAL;
