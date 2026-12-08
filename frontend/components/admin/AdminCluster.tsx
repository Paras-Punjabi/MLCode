"use client";

import { useEffect, useState } from "react";
import useAxios from "@/hooks/useAxios";
import Loader from "@/components/Loader";
import ErrorState from "@/components/ErrorState";
import TablePagination, { paginateItems } from "@/components/TablePagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getApiErrorMessage } from "@/lib/utils";
import {
  Activity,
  Box,
  Cpu,
  Eye,
  HardDrive,
  RefreshCw,
  Search,
  Server,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface ClusterNodeCondition {
  type: string;
  status: string;
  reason: string | null;
  message: string | null;
  lastTransitionTime: string | null;
}

interface ClusterNodeAnalytics {
  name: string;
  status: "Ready" | "NotReady";
  unschedulable: boolean;
  roles: string[];
  internalIP: string | null;
  cpuMillicores: number | null;
  cpuAllocatableMillicores: number | null;
  cpuCapacityMillicores: number | null;
  cpuRequestedMillicores: number;
  cpuPercent: number | null;
  memoryMiB: number | null;
  memoryAllocatableMiB: number | null;
  memoryCapacityMiB: number | null;
  memoryRequestedMiB: number;
  memoryPercent: number | null;
  ephemeralStorageMiB: number | null;
  podsCapacity: number | null;
  notebookPodCount: number;
  totalPodCount: number | null;
  ageSeconds: number | null;
  createdAt: string | null;
  kubeletVersion: string | null;
  osImage: string | null;
  architecture: string | null;
  containerRuntimeVersion: string | null;
  kernelVersion: string | null;
  conditions: ClusterNodeCondition[];
  hasPressure: boolean;
}

interface ClusterAnalyticsResponse {
  summary: {
    totalNodes: number;
    readyNodes: number;
    notReadyNodes: number;
    cordonedNodes: number;
    pressureNodes: number;
    totalCpuUsedMillicores: number;
    totalCpuAllocatableMillicores: number;
    clusterCpuPercent: number | null;
    totalMemoryUsedMiB: number;
    totalMemoryAllocatableMiB: number;
    clusterMemoryPercent: number | null;
    totalNotebookPods: number;
    totalClusterPods: number | null;
    totalPodCapacity: number;
  };
  nodes: ClusterNodeAnalytics[];
  generatedAt?: string;
}

type NodeFilter = "ALL" | "READY" | "ISSUES";

function formatCpu(millicores?: number | null) {
  if (millicores === null || millicores === undefined) return "—";
  if (millicores >= 1000) return `${(millicores / 1000).toFixed(2)} cores`;
  return `${Math.round(millicores)}m`;
}

function formatMemory(mib?: number | null) {
  if (mib === null || mib === undefined) return "—";
  if (mib >= 1024) return `${(mib / 1024).toFixed(2)} GiB`;
  return `${Math.round(mib)} MiB`;
}

function formatUptime(seconds?: number | null) {
  if (seconds === null || seconds === undefined) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export default function AdminCluster() {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<NodeFilter>("ALL");
  const [nodesPage, setNodesPage] = useState(1);
  const [refreshIntervalSec, setRefreshIntervalSec] = useState<string>("30");
  const [selectedNode, setSelectedNode] =
    useState<ClusterNodeAnalytics | null>(null);

  const [{ data, loading, error }, refetch] = useAxios<{
    success: boolean;
    data: ClusterAnalyticsResponse | null;
    message?: string;
  }>(
    {
      url: "/admin/analytics/cluster",
    },
    { useCache: false, autoCancel: false },
  );

  useEffect(() => {
    const interval = Number(refreshIntervalSec);
    if (!interval || Number.isNaN(interval)) return;
    const id = setInterval(() => {
      refetch().catch(() => {});
    }, interval * 1000);
    return () => clearInterval(id);
  }, [refreshIntervalSec, refetch]);

  if (loading && !data) {
    return <Loader />;
  }

  const payload = data?.data;
  if (error || !data || data.success === false || !payload) {
    const message =
      data?.message ||
      getApiErrorMessage(
        error,
        "Unable to fetch Kubernetes cluster node telemetry.",
      );
    return (
      <div className="py-6">
        <ErrorState
          title="Failed to load cluster analytics"
          message={message}
          onRetry={() => {
            refetch().catch(() => {});
          }}
        />
      </div>
    );
  }

  const { summary, nodes, generatedAt } = payload;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredNodes = nodes.filter((node) => {
    if (statusFilter === "READY" && node.status !== "Ready") return false;
    if (
      statusFilter === "ISSUES" &&
      node.status === "Ready" &&
      !node.hasPressure &&
      !node.unschedulable
    ) {
      return false;
    }

    if (!normalizedQuery) return true;
    return (
      node.name.toLowerCase().includes(normalizedQuery) ||
      (node.internalIP ?? "").toLowerCase().includes(normalizedQuery) ||
      (node.osImage ?? "").toLowerCase().includes(normalizedQuery) ||
      node.roles.some((r) => r.toLowerCase().includes(normalizedQuery))
    );
  });

  const paginatedNodes = paginateItems(filteredNodes, nodesPage, 10);

  const utilizationChartData = nodes.map((node) => ({
    name: node.name,
    cpuPercent: node.cpuPercent ?? 0,
    memoryPercent: node.memoryPercent ?? 0,
  }));

  const podChartData = nodes.map((node) => ({
    name: node.name,
    notebookPods: node.notebookPodCount,
    otherPods:
      node.totalPodCount !== null
        ? Math.max(0, node.totalPodCount - node.notebookPodCount)
        : 0,
  }));

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            Cluster Analytics
          </h2>
          <p className="text-sm text-muted-foreground">
            Kubernetes cluster node capacity, utilization, conditions, and
            scheduled workloads.
            {generatedAt && (
              <span className="ml-2 text-xs text-muted-foreground/75">
                Updated {new Date(generatedAt).toLocaleTimeString()}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={refreshIntervalSec}
            onValueChange={setRefreshIntervalSec}
          >
            <SelectTrigger className="w-36 bg-card border-border cursor-pointer">
              <SelectValue placeholder="Auto refresh" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Auto: Off</SelectItem>
              <SelectItem value="10">Auto: 10s</SelectItem>
              <SelectItem value="30">Auto: 30s</SelectItem>
              <SelectItem value="60">Auto: 60s</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            className="cursor-pointer gap-2 border-border bg-card"
            disabled={loading}
            onClick={() => {
              refetch().catch(() => {});
            }}
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* 4 Cluster KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Cluster Nodes
            </CardTitle>
            <Server className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {summary.readyNodes}
              <span className="text-base font-normal text-muted-foreground ml-1">
                / {summary.totalNodes} Ready
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.notReadyNodes > 0 || summary.pressureNodes > 0 ? (
                <span className="text-rose-400 font-medium">
                  {summary.notReadyNodes} not ready • {summary.pressureNodes}{" "}
                  pressure
                </span>
              ) : summary.cordonedNodes > 0 ? (
                `${summary.cordonedNodes} cordoned`
              ) : (
                "All nodes healthy"
              )}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Cluster CPU Usage
            </CardTitle>
            <Cpu className="size-4 text-sky-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {summary.clusterCpuPercent !== null
                ? `${summary.clusterCpuPercent}%`
                : formatCpu(summary.totalCpuUsedMillicores)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {formatCpu(summary.totalCpuUsedMillicores)} /{" "}
              {formatCpu(summary.totalCpuAllocatableMillicores)} allocatable
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Cluster Memory Usage
            </CardTitle>
            <HardDrive className="size-4 text-purple-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {summary.clusterMemoryPercent !== null
                ? `${summary.clusterMemoryPercent}%`
                : formatMemory(summary.totalMemoryUsedMiB)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {formatMemory(summary.totalMemoryUsedMiB)} /{" "}
              {formatMemory(summary.totalMemoryAllocatableMiB)} allocatable
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Scheduled Pods
            </CardTitle>
            <Box className="size-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tabular-nums">
              {summary.totalClusterPods ?? summary.totalNotebookPods}
              <span className="text-base font-normal text-muted-foreground ml-1">
                / {summary.totalPodCapacity}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.totalNotebookPods} notebook pod
              {summary.totalNotebookPods === 1 ? "" : "s"} running
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Node Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base">
              Node CPU &amp; Memory Utilization (%)
            </CardTitle>
            <CardDescription>
              Percentage of allocatable CPU and memory consumed per node.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {utilizationChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No cluster nodes detected.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={utilizationChartData}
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
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [`${val}%`, undefined]}
                    contentStyle={{
                      backgroundColor: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="cpuPercent"
                    name="CPU %"
                    fill="#38bdf8"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="memoryPercent"
                    name="Memory %"
                    fill="#a855f7"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base">
              Scheduled Pods by Node
            </CardTitle>
            <CardDescription>
              Active MLCode notebook pods vs other system/workload pods per
              node.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {podChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No cluster nodes detected.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={podChartData}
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
                    allowDecimals={false}
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="notebookPods"
                    name="Notebook Pods"
                    stackId="pods"
                    fill="#10b981"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="otherPods"
                    name="Other Pods"
                    stackId="pods"
                    fill="#64748b"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Nodes Table */}
      <Card className="border-border bg-card overflow-hidden">
        <CardHeader className="border-b border-border flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Cluster Nodes</CardTitle>
            <CardDescription>
              Click any node to inspect conditions, requests vs limits, and host
              details.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search node, IP, role..."
                className="pl-9 bg-background/50 border-border h-9"
              />
            </div>
            {(["ALL", "READY", "ISSUES"] as const).map((filterKey) => (
              <Button
                key={filterKey}
                type="button"
                size="sm"
                variant={statusFilter === filterKey ? "default" : "outline"}
                onClick={() => setStatusFilter(filterKey)}
                className="cursor-pointer text-xs"
              >
                {filterKey === "ALL"
                  ? "All"
                  : filterKey === "READY"
                    ? "Ready"
                    : "Issues"}
              </Button>
            ))}
          </div>
        </CardHeader>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead>Node</TableHead>
                <TableHead>Roles</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>CPU</TableHead>
                <TableHead>Memory</TableHead>
                <TableHead>Pods</TableHead>
                <TableHead>Kubelet / OS</TableHead>
                <TableHead>Age</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredNodes.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={9}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    No cluster nodes match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedNodes.items.map((node) => (
                  <TableRow
                    key={node.name}
                    onClick={() => setSelectedNode(node)}
                    className="border-border cursor-pointer hover:bg-muted/40 transition-colors"
                  >
                    <TableCell>
                      <div className="font-mono text-sm font-semibold text-foreground">
                        {node.name}
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {node.internalIP ?? "—"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {node.roles.map((r) => (
                          <Badge
                            key={r}
                            variant="secondary"
                            className="text-[10px] uppercase"
                          >
                            {r}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge
                          variant="outline"
                          className={
                            node.status === "Ready"
                              ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/25"
                              : "text-rose-400 bg-rose-500/10 border-rose-500/25"
                          }
                        >
                          {node.status}
                        </Badge>
                        {node.unschedulable && (
                          <Badge
                            variant="outline"
                            className="text-amber-400 bg-amber-500/10 border-amber-500/25 text-[10px]"
                          >
                            Cordoned
                          </Badge>
                        )}
                        {node.hasPressure && (
                          <Badge
                            variant="outline"
                            className="text-rose-400 bg-rose-500/10 border-rose-500/25 text-[10px]"
                          >
                            Pressure
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="min-w-[140px]">
                      <div className="text-xs tabular-nums">
                        {formatCpu(node.cpuMillicores)} /{" "}
                        {formatCpu(node.cpuAllocatableMillicores)}
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                        <div
                          className="h-full rounded-full bg-sky-400"
                          style={{
                            width: `${Math.min(100, node.cpuPercent ?? 0)}%`,
                          }}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="min-w-[150px]">
                      <div className="text-xs tabular-nums">
                        {formatMemory(node.memoryMiB)} /{" "}
                        {formatMemory(node.memoryAllocatableMiB)}
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                        <div
                          className="h-full rounded-full bg-purple-400"
                          style={{
                            width: `${Math.min(100, node.memoryPercent ?? 0)}%`,
                          }}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      <span className="font-medium text-emerald-400">
                        {node.notebookPodCount} nb
                      </span>
                      {node.totalPodCount !== null && (
                        <span className="text-muted-foreground">
                          {" "}
                          / {node.totalPodCount} total
                        </span>
                      )}
                      {node.podsCapacity !== null && (
                        <span className="text-muted-foreground">
                          {" "}
                          ({node.podsCapacity} max)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">
                      <div>{node.kubeletVersion ?? "—"}</div>
                      <div className="truncate">{node.osImage ?? "—"}</div>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                      {formatUptime(node.ageSeconds)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="cursor-pointer gap-1.5 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedNode(node);
                        }}
                      >
                        <Eye className="size-3.5" />
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <TablePagination
          page={paginatedNodes.page}
          totalPages={paginatedNodes.totalPages}
          totalItems={paginatedNodes.totalItems}
          startIndex={paginatedNodes.startIndex}
          endIndex={paginatedNodes.endIndex}
          onPageChange={setNodesPage}
          itemLabel="nodes"
          className="px-4 py-3 border-t border-border"
        />
      </Card>

      {/* Node Inspect Modal */}
      <Dialog
        open={selectedNode !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedNode(null);
        }}
      >
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto border-border bg-card p-6 gap-5">
          {selectedNode && (
            <>
              <DialogHeader className="pr-8 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="font-mono text-lg">
                    {selectedNode.name}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={
                      selectedNode.status === "Ready"
                        ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/25"
                        : "text-rose-400 bg-rose-500/10 border-rose-500/25"
                    }
                  >
                    {selectedNode.status}
                  </Badge>
                  {selectedNode.roles.map((r) => (
                    <Badge key={r} variant="secondary" className="uppercase">
                      {r}
                    </Badge>
                  ))}
                </div>
                <DialogDescription className="font-mono text-xs">
                  IP: {selectedNode.internalIP ?? "—"} · Uptime:{" "}
                  {formatUptime(selectedNode.ageSeconds)}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-border bg-background/50 p-3">
                  <div className="text-xs text-muted-foreground">CPU Usage</div>
                  <div className="text-lg font-bold tabular-nums mt-1">
                    {formatCpu(selectedNode.cpuMillicores)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Req {formatCpu(selectedNode.cpuRequestedMillicores)} / Cap{" "}
                    {formatCpu(selectedNode.cpuAllocatableMillicores)}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background/50 p-3">
                  <div className="text-xs text-muted-foreground">
                    Memory Usage
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-1">
                    {formatMemory(selectedNode.memoryMiB)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Req {formatMemory(selectedNode.memoryRequestedMiB)} / Cap{" "}
                    {formatMemory(selectedNode.memoryAllocatableMiB)}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background/50 p-3">
                  <div className="text-xs text-muted-foreground">
                    Ephemeral Disk
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-1">
                    {formatMemory(selectedNode.ephemeralStorageMiB)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Allocatable storage
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background/50 p-3">
                  <div className="text-xs text-muted-foreground">
                    Scheduled Pods
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-1">
                    {selectedNode.totalPodCount ??
                      selectedNode.notebookPodCount}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      / {selectedNode.podsCapacity ?? "—"}
                    </span>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {selectedNode.notebookPodCount} notebook pod
                    {selectedNode.notebookPodCount === 1 ? "" : "s"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border bg-background/40 p-4 text-xs">
                <div>
                  <span className="text-muted-foreground">OS Image:</span>{" "}
                  <span className="font-medium">
                    {selectedNode.osImage ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Architecture:</span>{" "}
                  <span className="font-mono">
                    {selectedNode.architecture ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Kubelet:</span>{" "}
                  <span className="font-mono">
                    {selectedNode.kubeletVersion ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    Container Runtime:
                  </span>{" "}
                  <span className="font-mono">
                    {selectedNode.containerRuntimeVersion ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Kernel:</span>{" "}
                  <span className="font-mono">
                    {selectedNode.kernelVersion ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Created:</span>{" "}
                  <span>
                    {selectedNode.createdAt
                      ? new Date(selectedNode.createdAt).toLocaleString()
                      : "—"}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold flex items-center gap-2">
                  <Activity className="size-4 text-primary" />
                  Node Conditions
                </h4>
                <div className="rounded-lg border border-border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-xs">Condition</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs">Reason</TableHead>
                        <TableHead className="text-xs">Message</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedNode.conditions.map((cond) => (
                        <TableRow key={cond.type} className="border-border">
                          <TableCell className="text-xs font-medium">
                            {cond.type}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                (cond.type === "Ready" &&
                                  cond.status === "True") ||
                                (cond.type !== "Ready" &&
                                  cond.status === "False")
                                  ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/25 text-[11px]"
                                  : "text-rose-400 bg-rose-500/10 border-rose-500/25 text-[11px]"
                              }
                            >
                              {cond.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-mono text-muted-foreground">
                            {cond.reason ?? "—"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {cond.message ?? "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
