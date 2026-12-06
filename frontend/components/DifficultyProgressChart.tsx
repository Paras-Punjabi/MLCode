"use client";

import { useSyncExternalStore } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export interface DifficultyStatsMap {
  EASY: { solved: number; total: number };
  MEDIUM: { solved: number; total: number };
  HARD: { solved: number; total: number };
}

interface DifficultyProgressChartProps {
  difficultyStats: DifficultyStatsMap;
  solvedProblemsCount: number;
  totalProblemsCount: number;
}

const DIFFICULTY_META: Array<{
  key: "EASY" | "MEDIUM" | "HARD";
  label: string;
  color: string;
  barClass: string;
  trackClass: string;
  textClass: string;
}> = [
  {
    key: "EASY",
    label: "Easy",
    color: "#10b981",
    barClass: "bg-emerald-500",
    trackClass: "bg-emerald-500/15",
    textClass: "text-emerald-400",
  },
  {
    key: "MEDIUM",
    label: "Medium",
    color: "#f59e0b",
    barClass: "bg-amber-500",
    trackClass: "bg-amber-500/15",
    textClass: "text-amber-400",
  },
  {
    key: "HARD",
    label: "Hard",
    color: "#f43f5e",
    barClass: "bg-rose-500",
    trackClass: "bg-rose-500/15",
    textClass: "text-rose-400",
  },
];

const emptySubscribe = () => () => {};

export default function DifficultyProgressChart({
  difficultyStats,
  solvedProblemsCount,
  totalProblemsCount,
}: DifficultyProgressChartProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const nonZeroSegments = DIFFICULTY_META.map((item) => ({
    name: item.label,
    value: difficultyStats[item.key].solved,
    color: item.color,
  })).filter((entry) => entry.value > 0);

  const chartData =
    nonZeroSegments.length > 0
      ? nonZeroSegments
      : [{ name: "Unsolved", value: 1, color: "rgba(148, 163, 184, 0.2)" }];

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative h-44 w-44 shrink-0">
        {isClient ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                innerRadius={54}
                outerRadius={76}
                paddingAngle={nonZeroSegments.length > 1 ? 3 : 0}
                strokeWidth={0}
              >
                {chartData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              {nonZeroSegments.length > 0 && (
                <Tooltip
                  formatter={(value) => [`${value} solved`, "Count"]}
                  contentStyle={{
                    backgroundColor: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: "8px",
                    color: "var(--color-foreground)",
                    fontSize: "12px",
                  }}
                  itemStyle={{ color: "var(--color-foreground)" }}
                />
              )}
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-full border-8 border-muted/40" />
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold tabular-nums text-foreground leading-none">
            {solvedProblemsCount}
          </span>
          <span className="text-xs text-muted-foreground mt-1">
            of {totalProblemsCount} solved
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-4">
        {DIFFICULTY_META.map(
          ({ key, label, barClass, trackClass, textClass }) => {
            const metric = difficultyStats[key];
            const pct =
              metric.total > 0
                ? Math.min(100, Math.round((metric.solved / metric.total) * 100))
                : 0;
            return (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className={`font-semibold ${textClass}`}>{label}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    <span className="text-foreground font-semibold">
                      {metric.solved}
                    </span>{" "}
                    / {metric.total} ({pct}%)
                  </span>
                </div>
                <div
                  className={`h-2.5 w-full rounded-full overflow-hidden ${trackClass}`}
                >
                  <div
                    className={`h-full rounded-full transition-all ${barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          },
        )}
      </div>
    </div>
  );
}
