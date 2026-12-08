"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import useAxios from "@/hooks/useAxios";
import axiosInstance from "@/configs/axios.config";
import Loader from "@/components/Loader";
import ErrorState from "@/components/ErrorState";
import TablePagination, { paginateItems } from "@/components/TablePagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { getApiErrorMessage, getFullAPIURL } from "@/lib/utils";
import { toast } from "sonner";
import {
  Activity,
  CheckCircle2,
  Cpu,
  ExternalLink,
  HardDrive,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Terminal,
} from "lucide-react";
import {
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

interface NotebookPodAnalytics {
  podName?: string;
  sessionId?: string;
  restartCount?: number;
  startTime?: string;
  uptimeSeconds?: number;
  currentStatus?: string;
  ready?: boolean;
  stateReason?: string | null;
  stateMessage?: string | null;
  nodeName?: string;
  podIP?: string;
  cpuMillicores?: number | null;
  memoryMiB?: number | null;
  userId?: string;
  problem?: string;
  username?: string | null;
  email?: string;
  name?: string | null;
}

interface PodCondition {
  type: string;
  status: string;
  reason: string | null;
  message: string | null;
  lastTransitionTime: string | null;
}

interface PodEvent {
  type: string;
  reason: string;
  message: string;
  count: number;
  lastTimestamp: string | null;
}

interface PodDetailsPayload extends NotebookPodAnalytics {
  conditions: PodCondition[];
  events: PodEvent[];
  logs: string;
}

interface NotebookSummary {
  totalPods: number;
  runningPods: number;
  pendingPods: number;
  unhealthyPods: number;
  readyPods: number;
  totalRestarts: number;
  totalCpuMillicores: number;
  totalMemoryMiB: number;
  avgUptimeSeconds: number;
  statusBreakdown: { status: string; count: number }[];
  ageBuckets: { bucket: string; count: number }[];
  byProblem: { problem: string; count: number }[];
  byNode: { nodeName: string; count: number }[];
}

interface AnalyticsPayload {
  success: boolean;
  message?: string;
  data: {
    notebooksData?: NotebookPodAnalytics[];
    notebookSummary?: NotebookSummary;
    generatedAt?: string;
  } | null;
}

const STATUS_COLORS: Record<string, string> = {
  Running: "#10b981",
  Pending: "#f59e0b",
  CrashLoopBackOff: "#f43f5e",
  ImagePullBackOff: "#fb7185",
  ErrImagePull: "#fb7185",
  Failed: "#ef4444",
  Unknown: "#64748b",
};

function getPodStatusBadgeClass(status?: string, stateReason?: string | null) {
  if (
    stateReason &&
    [
      "CrashLoopBackOff",
      "ImagePullBackOff",
      "ErrImagePull",
      "OOMKilled",
      "Error",
    ].includes(stateReason)
  ) {
    return "text-rose-400 bg-rose-500/10 border-rose-500/25";
  }
  switch (status) {
    case "Running":
      return "text-emerald-400 bg-emerald-500/10 border-emerald-500/25";
    case "Pending":
      return "text-amber-400 bg-amber-500/10 border-amber-500/25";
    case "Failed":
      return "text-rose-400 bg-rose-500/10 border-rose-500/25";
    default:
      return "text-muted-foreground bg-secondary border-border";
  }
}

function formatUptime(seconds?: number) {
  if (!seconds || seconds <= 0) return "0s";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCpu(millicores?: number | null) {
  if (millicores === null || millicores === undefined) return "—";
  return `${Math.round(millicores)}m`;
}

function formatMemory(mib?: number | null) {
  if (mib === null || mib === undefined) return "—";
  if (mib >= 1024) return `${(mib / 1024).toFixed(2)} GiB`;
  return `${Math.round(mib)} MiB`;
}

export default function AdminAnalytics() {
  const [{ data, loading, error }, refetch] = useAxios<AnalyticsPayload>(
    {
      url: "/admin/analytics",
      method: "GET",
    },
    { useCache: false, autoCancel: false },
  );

  const [refreshIntervalSec, setRefreshIntervalSec] = useState<string>("0");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "RUNNING" | "PENDING" | "UNHEALTHY"
  >("ALL");
  const [podsPage, setPodsPage] = useState(1);

  const [selectedPod, setSelectedPod] = useState<NotebookPodAnalytics | null>(
    null,
  );
  const [podDetails, setPodDetails] = useState<PodDetailsPayload | null>(null);
  const [podDetailsLoading, setPodDetailsLoading] = useState(false);
  const [podDetailsError, setPodDetailsError] = useState<string | null>(null);

  const [terminateTarget, setTerminateTarget] =
    useState<NotebookPodAnalytics | null>(null);
  const [terminating, setTerminating] = useState(false);

  useEffect(() => {
    const seconds = Number(refreshIntervalSec);
    if (!seconds) return;
    const id = setInterval(() => {
      refetch().catch(() => {});
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [refreshIntervalSec, refetch]);

  const loadPodDetails = useCallback(async (sessionId: string) => {
    setPodDetailsLoading(true);
    setPodDetailsError(null);
    try {
      const response = await axiosInstance.get<{
        success: boolean;
        data: PodDetailsPayload | null;
        message?: string;
      }>(`/admin/analytics/pod/${sessionId}`);

      if (response.data?.success && response.data?.data) {
        setPodDetails(response.data.data);
      } else {
        setPodDetailsError(
          response.data?.message || "Unable to fetch pod details.",
        );
      }
    } catch (err) {
      setPodDetailsError(
        getApiErrorMessage(err, "Unable to fetch pod metrics and logs."),
      );
    } finally {
      setPodDetailsLoading(false);
    }
  }, []);

  const handleSelectSession = (pod: NotebookPodAnalytics) => {
    setSelectedPod(pod);
    setPodDetails(null);
    if (pod.sessionId) {
      loadPodDetails(pod.sessionId);
    }
  };

  const handleTerminatePod = async () => {
    if (!terminateTarget?.sessionId) return;
    setTerminating(true);
    try {
      const response = await axiosInstance.delete<{
        success: boolean;
        message?: string;
      }>(`/admin/analytics/pod/${terminateTarget.sessionId}`);
      if (response.status < 400 && response.data?.success) {
        toast.success(
          response.data.message || "Notebook pod terminated successfully",
        );
        if (selectedPod?.sessionId === terminateTarget.sessionId) {
          setSelectedPod(null);
          setPodDetails(null);
        }
        setTerminateTarget(null);
        await refetch().catch(() => {});
      } else {
        toast.error(response.data?.message || "Failed to terminate pod");
      }
    } catch (err) {
      toast.error(
        getApiErrorMessage(err, "Unable to terminate notebook pod."),
      );
    } finally {
      setTerminating(false);
    }
  };

  if (loading && !data) {
    return <Loader />;
  }

  if (error || !data || data.success === false || !data.data) {
    const errorMessage =
      data?.message ||
      getApiErrorMessage(
        error,
        "Unable to fetch admin analytics. Make sure you have admin access and the backend is running.",
      );

    return (
      <div className="py-6">
        <ErrorState
          title="Failed to load analytics"
          message={errorMessage}
          onRetry={() => {
            refetch().catch(() => {});
          }}
        />
      </div>
    );
  }

  const analytics = data.data;
  const notebooksData = Array.isArray(analytics.notebooksData)
    ? analytics.notebooksData
    : [];
  const summary: NotebookSummary = analytics.notebookSummary ?? {
    totalPods: notebooksData.length,
    runningPods: notebooksData.filter((p) => p.currentStatus === "Running")
      .length,
    pendingPods: notebooksData.filter((p) => p.currentStatus === "Pending")
      .length,
    unhealthyPods: 0,
    readyPods: notebooksData.filter((p) => p.ready).length,
    totalRestarts: notebooksData.reduce(
      (s, p) => s + (p.restartCount ?? 0),
      0,
    ),
    totalCpuMillicores: 0,
    totalMemoryMiB: 0,
    avgUptimeSeconds: 0,
    statusBreakdown: [],
    ageBuckets: [],
    byProblem: [],
    byNode: [],
  };

  const podResourceChartData = notebooksData.map((pod) => ({
    name: pod.sessionId ? pod.sessionId.slice(0, 8) : "pod",
    problem: pod.problem || "unknown",
    cpu: pod.cpuMillicores ?? 0,
    memory: pod.memoryMiB ?? 0,
  }));

  const isPodUnhealthy = (pod: NotebookPodAnalytics) =>
    pod.currentStatus === "Failed" ||
    Boolean(
      pod.stateReason &&
        [
          "CrashLoopBackOff",
          "ImagePullBackOff",
          "ErrImagePull",
          "OOMKilled",
          "Error",
        ].includes(pod.stateReason),
    );

  const filteredPods = notebooksData.filter((pod) => {
    const unhealthy = isPodUnhealthy(pod);
    if (
      statusFilter === "RUNNING" &&
      (pod.currentStatus !== "Running" || unhealthy)
    ) {
      return false;
    }
    if (
      statusFilter === "PENDING" &&
      (pod.currentStatus !== "Pending" || unhealthy)
    ) {
      return false;
    }
    if (statusFilter === "UNHEALTHY" && !unhealthy) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return [
      pod.name,
      pod.username,
      pod.email,
      pod.userId,
      pod.problem,
      pod.sessionId,
      pod.nodeName,
      pod.podName,
    ]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(q));
  });

  const paginatedPods = paginateItems(filteredPods, podsPage, 10);

  const activeModalPod = podDetails ?? selectedPod;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight">
              Notebook Pod Analytics
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
              <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Live Kubernetes telemetry, CPU/memory consumption, health, and active
            sessions for notebook pods
            {analytics.generatedAt
              ? ` • Updated ${formatDateTime(analytics.generatedAt)}`
              : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={refreshIntervalSec}
            onValueChange={setRefreshIntervalSec}
          >
            <SelectTrigger className="w-36 cursor-pointer">
              <SelectValue placeholder="Auto-refresh" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Auto: Off</SelectItem>
              <SelectItem value="10">Auto: 10s</SelectItem>
              <SelectItem value="30">Auto: 30s</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            className="cursor-pointer"
            disabled={loading}
            onClick={() => {
              refetch().catch(() => {});
            }}
          >
            <RefreshCw
              className={`mr-2 size-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* Top Notebook Pod KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Notebook Pods
            </CardTitle>
            <Activity className="size-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {summary.totalPods}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.runningPods} running • {summary.readyPods} ready
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Pod CPU
            </CardTitle>
            <Cpu className="size-4 text-sky-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {formatCpu(summary.totalCpuMillicores)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Across {summary.totalPods} active pod
              {summary.totalPods === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Pod Memory
            </CardTitle>
            <HardDrive className="size-4 text-purple-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {formatMemory(summary.totalMemoryMiB)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Avg session age: {formatUptime(summary.avgUptimeSeconds)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pod Health &amp; Restarts
            </CardTitle>
            <RotateCcw className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums">
                {summary.totalRestarts}
              </span>
              <span className="text-xs text-muted-foreground">restarts</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.unhealthyPods > 0 ? (
                <span className="text-rose-400 font-medium">
                  {summary.unhealthyPods} unhealthy
                </span>
              ) : (
                "All active pods healthy"
              )}
              {summary.pendingPods > 0
                ? ` • ${summary.pendingPods} pending`
                : ""}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Primary Charts Row (Notebook Pods Only) */}
      <div className="grid grid-cols-1 gap-4">
        {/* Notebook Resource Usage Bar Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Active Pod CPU &amp; Memory Usage
            </CardTitle>
            <CardDescription>
              Live resource consumption per running notebook pod (millicores &amp;
              MiB).
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {podResourceChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No active notebook pods to chart right now.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={podResourceChartData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.15)"
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(193 25% 11%)",
                      border: "1px solid hsl(193 22% 18%)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="cpu"
                    name="CPU (m)"
                    fill="#38bdf8"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="memory"
                    name="Memory (MiB)"
                    fill="#a855f7"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Secondary Analytics Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Notebook Status & Age Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Notebook Status &amp; Session Age
            </CardTitle>
            <CardDescription>
              Pod phase health and duration breakdown.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {summary.statusBreakdown.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No active pods
              </p>
            ) : (
              <div className="flex items-center gap-4">
                <div className="h-40 w-40 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={summary.statusBreakdown}
                        dataKey="count"
                        nameKey="status"
                        innerRadius={38}
                        outerRadius={60}
                        paddingAngle={3}
                      >
                        {summary.statusBreakdown.map((entry) => (
                          <Cell
                            key={entry.status}
                            fill={STATUS_COLORS[entry.status] || "#38bdf8"}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "hsl(193 25% 11%)",
                          border: "1px solid hsl(193 22% 18%)",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-2">
                  {summary.statusBreakdown.map((item) => (
                    <div
                      key={item.status}
                      className="flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              STATUS_COLORS[item.status] || "#38bdf8",
                          }}
                        />
                        <span>{item.status}</span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-border pt-3">
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Session Age Distribution
              </p>
              <div className="grid grid-cols-4 gap-2">
                {summary.ageBuckets.map((b) => (
                  <div
                    key={b.bucket}
                    className="rounded-md border border-border bg-background/40 p-2 text-center"
                  >
                    <div className="text-base font-bold tabular-nums">
                      {b.count}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {b.bucket}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Active Pod Distribution (Problem & Node) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Server className="size-4 text-primary" />
              Pod Distribution (By Problem &amp; Node)
            </CardTitle>
            <CardDescription>
              Where running notebook pods are scheduled across problems and
              nodes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                By Problem
              </p>
              {summary.byProblem.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No active pods running right now.
                </p>
              ) : (
                summary.byProblem.map((item) => {
                  const pct =
                    summary.totalPods > 0
                      ? Math.round((item.count / summary.totalPods) * 100)
                      : 0;
                  return (
                    <div key={item.problem} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-medium">
                          {item.problem}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {item.count} pod{item.count === 1 ? "" : "s"} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="border-t border-border pt-3 space-y-2.5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                By Node
              </p>
              {summary.byNode.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No node placement data.
                </p>
              ) : (
                summary.byNode.map((item) => {
                  const pct =
                    summary.totalPods > 0
                      ? Math.round((item.count / summary.totalPods) * 100)
                      : 0;
                  return (
                    <div key={item.nodeName} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-medium">
                          {item.nodeName}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {item.count} pod{item.count === 1 ? "" : "s"} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Notebook Sessions Table */}
      <Card>
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4 text-primary" />
              Active Notebook Sessions
            </CardTitle>
            <CardDescription>
              Click any session row to view live pod metrics, events, and logs.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user, problem, pod..."
                className="pl-8 h-9"
              />
            </div>

            {(["ALL", "RUNNING", "PENDING", "UNHEALTHY"] as const).map(
              (filter) => (
                <Button
                  key={filter}
                  variant={statusFilter === filter ? "default" : "outline"}
                  size="sm"
                  className="cursor-pointer"
                  onClick={() => setStatusFilter(filter)}
                >
                  {filter === "ALL"
                    ? `All (${notebooksData.length})`
                    : filter === "RUNNING"
                      ? `Running (${summary.runningPods})`
                      : filter === "PENDING"
                        ? `Pending (${summary.pendingPods})`
                        : `Unhealthy (${summary.unhealthyPods})`}
                </Button>
              ),
            )}
          </div>
        </CardHeader>

        <CardContent>
          <div className="overflow-hidden rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">User</TableHead>
                  <TableHead className="px-4">Problem</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-4 text-right">CPU</TableHead>
                  <TableHead className="px-4 text-right">Memory</TableHead>
                  <TableHead className="px-4 text-right">Uptime</TableHead>
                  <TableHead className="px-4">Node</TableHead>
                  <TableHead className="px-4 text-right">Restarts</TableHead>
                  <TableHead className="px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPods.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      {notebooksData.length === 0
                        ? "No active notebook pods running right now."
                        : "No notebook pods match your current filter."}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedPods.items.map((pod, idx) => (
                    <TableRow
                      key={pod.sessionId ?? `${pod.userId}-${idx}`}
                      className="cursor-pointer"
                      onClick={() => handleSelectSession(pod)}
                    >
                      <TableCell className="px-4">
                        <div className="flex flex-col">
                          <span className="font-medium">
                            {pod.name?.trim() ||
                              pod.username ||
                              pod.email ||
                              "Unknown"}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {pod.username ? `@${pod.username}` : pod.email || "—"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        {pod.problem ? (
                          <Link
                            href={`/problems/${pod.problem}?tab=question`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                          >
                            {pod.problem}
                            <ExternalLink className="size-3" />
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="px-4">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={getPodStatusBadgeClass(
                              pod.currentStatus,
                              pod.stateReason,
                            )}
                          >
                            {pod.stateReason || pod.currentStatus || "Unknown"}
                          </Badge>
                          {pod.ready && (
                            <CheckCircle2 className="size-3.5 text-emerald-400" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-4 text-right font-mono text-xs tabular-nums">
                        {formatCpu(pod.cpuMillicores)}
                      </TableCell>
                      <TableCell className="px-4 text-right font-mono text-xs tabular-nums">
                        {formatMemory(pod.memoryMiB)}
                      </TableCell>
                      <TableCell className="px-4 text-right font-mono text-xs text-muted-foreground tabular-nums">
                        {formatUptime(pod.uptimeSeconds)}
                      </TableCell>
                      <TableCell className="px-4 font-mono text-xs">
                        {pod.nodeName || "—"}
                      </TableCell>
                      <TableCell className="px-4 text-right font-mono text-xs tabular-nums">
                        {pod.restartCount ?? 0}
                      </TableCell>
                      <TableCell
                        className="px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {pod.sessionId && pod.currentStatus === "Running" && (
                            <Button
                              asChild
                              size="sm"
                              className="h-8 gap-1 bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                            >
                              <Link
                                href={getFullAPIURL(
                                  `/notebook/${pod.sessionId}/lab`,
                                )}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Open Session
                                <ExternalLink className="size-3.5" />
                              </Link>
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            className="cursor-pointer h-8"
                            onClick={() => handleSelectSession(pod)}
                          >
                            Metrics
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            className="cursor-pointer h-8 gap-1"
                            disabled={!pod.sessionId}
                            onClick={() => setTerminateTarget(pod)}
                          >
                            <PowerOff className="size-3.5" />
                            Terminate
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <TablePagination
            page={paginatedPods.page}
            totalPages={paginatedPods.totalPages}
            totalItems={paginatedPods.totalItems}
            startIndex={paginatedPods.startIndex}
            endIndex={paginatedPods.endIndex}
            onPageChange={setPodsPage}
            itemLabel="pods"
          />
        </CardContent>
      </Card>

      {/* Pod Metrics Inspector Dialog */}
      <Dialog
        open={!!selectedPod}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedPod(null);
            setPodDetails(null);
            setPodDetailsError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2">
                  <span>Pod Metrics &amp; Telemetry</span>
                  {activeModalPod && (
                    <Badge
                      variant="outline"
                      className={getPodStatusBadgeClass(
                        activeModalPod.currentStatus,
                        activeModalPod.stateReason,
                      )}
                    >
                      {activeModalPod.stateReason ||
                        activeModalPod.currentStatus ||
                        "Unknown"}
                    </Badge>
                  )}
                </DialogTitle>
                <DialogDescription className="font-mono text-xs mt-1">
                  Session ID: {activeModalPod?.sessionId || "—"}
                </DialogDescription>
              </div>

              <div className="flex items-center gap-2">
                {activeModalPod?.sessionId &&
                  activeModalPod.currentStatus === "Running" && (
                    <Button
                      asChild
                      size="sm"
                      className="gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                    >
                      <Link
                        href={getFullAPIURL(
                          `/notebook/${activeModalPod.sessionId}/lab`,
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open Session
                        <ExternalLink className="size-3.5" />
                      </Link>
                    </Button>
                  )}
                {selectedPod?.sessionId && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="cursor-pointer"
                    disabled={podDetailsLoading}
                    onClick={() => loadPodDetails(selectedPod.sessionId!)}
                  >
                    <RefreshCw
                      className={`mr-1.5 size-3.5 ${podDetailsLoading ? "animate-spin" : ""}`}
                    />
                    Refresh
                  </Button>
                )}
                {selectedPod?.sessionId && (
                  <Button
                    variant="destructive"
                    size="sm"
                    className="cursor-pointer gap-1.5"
                    onClick={() => setTerminateTarget(selectedPod)}
                  >
                    <PowerOff className="size-3.5" />
                    Terminate Pod
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          {activeModalPod && (
            <div className="space-y-5 pt-2">
              {/* Pod Resource & Metadata Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-background/40 p-3">
                  <p className="text-xs text-muted-foreground">CPU Usage</p>
                  <p className="mt-1 text-xl font-bold font-mono tabular-nums">
                    {formatCpu(activeModalPod.cpuMillicores)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background/40 p-3">
                  <p className="text-xs text-muted-foreground">Memory Usage</p>
                  <p className="mt-1 text-xl font-bold font-mono tabular-nums">
                    {formatMemory(activeModalPod.memoryMiB)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background/40 p-3">
                  <p className="text-xs text-muted-foreground">Uptime</p>
                  <p className="mt-1 text-xl font-bold font-mono tabular-nums">
                    {formatUptime(activeModalPod.uptimeSeconds)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background/40 p-3">
                  <p className="text-xs text-muted-foreground">Restarts</p>
                  <p className="mt-1 text-xl font-bold font-mono tabular-nums">
                    {activeModalPod.restartCount ?? 0}
                  </p>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-background/40 p-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs text-muted-foreground">User</span>
                  <p className="font-medium">
                    {activeModalPod.name?.trim() ||
                      activeModalPod.username ||
                      activeModalPod.email ||
                      "Unknown"}{" "}
                    {activeModalPod.username
                      ? `(@${activeModalPod.username})`
                      : ""}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Problem</span>
                  <p className="font-mono text-xs mt-0.5">
                    {activeModalPod.problem || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Node</span>
                  <p className="font-mono text-xs mt-0.5">
                    {activeModalPod.nodeName || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Session ID</span>
                  <p className="font-mono text-xs mt-0.5 break-all">
                    {activeModalPod.sessionId || "—"}
                  </p>
                </div>
              </div>

              {podDetailsLoading && !podDetails && (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                  <Spinner className="size-5 text-primary" />
                  Loading pod conditions, events, and logs...
                </div>
              )}

              {podDetailsError && (
                <ErrorState
                  compact
                  title="Failed to load pod telemetry"
                  message={podDetailsError}
                  onRetry={
                    selectedPod?.sessionId
                      ? () => loadPodDetails(selectedPod.sessionId!)
                      : undefined
                  }
                />
              )}

              {podDetails && (
                <>
                  {/* Pod Conditions */}
                  {podDetails.conditions.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Pod Conditions
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {podDetails.conditions.map((c) => (
                          <Badge
                            key={c.type}
                            variant="outline"
                            className={
                              c.status === "True"
                                ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/25"
                                : "text-amber-400 bg-amber-500/10 border-amber-500/25"
                            }
                          >
                            {c.type}: {c.status}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recent Events */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Recent Kubernetes Events
                    </p>
                    {podDetails.events.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No recent events for this pod.
                      </p>
                    ) : (
                      <div className="max-h-44 overflow-y-auto rounded-lg border border-border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="px-3">Type</TableHead>
                              <TableHead className="px-3">Reason</TableHead>
                              <TableHead className="px-3">Message</TableHead>
                              <TableHead className="px-3 text-right">
                                Count
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {podDetails.events.map((ev, idx) => (
                              <TableRow key={`${ev.reason}-${idx}`}>
                                <TableCell className="px-3 text-xs">
                                  <Badge
                                    variant="outline"
                                    className={
                                      ev.type === "Warning"
                                        ? "text-amber-400 border-amber-500/30"
                                        : "text-emerald-400 border-emerald-500/30"
                                    }
                                  >
                                    {ev.type}
                                  </Badge>
                                </TableCell>
                                <TableCell className="px-3 font-mono text-xs">
                                  {ev.reason}
                                </TableCell>
                                <TableCell className="px-3 text-xs whitespace-normal">
                                  {ev.message}
                                </TableCell>
                                <TableCell className="px-3 text-right font-mono text-xs">
                                  {ev.count}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>

                  {/* Container Logs */}
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <Terminal className="size-3.5" />
                      Recent Container Logs (Last 80 Lines)
                    </p>
                    <pre className="max-h-60 overflow-auto rounded-lg border border-border bg-black/50 p-3 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap break-all">
                      {podDetails.logs?.trim() || "No logs available yet."}
                    </pre>
                  </div>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Terminate Pod Confirmation Dialog */}
      <AlertDialog
        open={!!terminateTarget}
        onOpenChange={(open) => {
          if (!open && !terminating) {
            setTerminateTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminate notebook pod?</AlertDialogTitle>
            <AlertDialogDescription>
              This will immediately delete the Kubernetes deployment and service
              for session{" "}
              <span className="font-mono text-foreground">
                {terminateTarget?.sessionId}
              </span>{" "}
              ({terminateTarget?.problem || "notebook"}). Any unsaved files not
              synced to MinIO will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={terminating}
              className="cursor-pointer"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={terminating}
              onClick={(e) => {
                e.preventDefault();
                handleTerminatePod();
              }}
              className="cursor-pointer bg-rose-600 hover:bg-rose-700 text-white"
            >
              {terminating ? "Terminating..." : "Yes, terminate pod"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
