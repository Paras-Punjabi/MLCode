"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import useAxios from "@/hooks/useAxios";
import axiosInstance from "@/configs/axios.config";
import Loader from "@/components/Loader";
import ErrorState from "@/components/ErrorState";
import TablePagination, { paginateItems } from "@/components/TablePagination";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getApiErrorMessage,
  getFullAPIURL,
  getMembershipTierInfo,
} from "@/lib/utils";
import { toast } from "sonner";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Crown,
  ExternalLink,
  Eye,
  Mail,
  PowerOff,
  RefreshCw,
  Search,
  Terminal,
  Users,
} from "lucide-react";

interface AdminUserActiveSession {
  sessionId?: string;
  problem?: string;
  currentStatus?: string;
  ready: boolean;
  cpuMillicores: number | null;
  memoryMiB: number | null;
  uptimeSeconds: number | null;
  podName?: string;
}

interface AdminUserRecord {
  userId: string;
  username: string | null;
  name: string | null;
  email: string | null;
  imageUrl: string | null;
  role: string | null;
  isMLCodeUser: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
  totalSubmissions: number;
  acceptedSubmissions: number;
  attemptedProblems: number;
  solvedProblems: number;
  acceptanceRate: number;
  lastSubmissionAt: string | null;
  activePodsCount: number;
  activeSessions: AdminUserActiveSession[];
}

interface AdminUsersResponse {
  summary: {
    totalUsers: number;
    activeSessionUsers: number;
    submittingUsers: number;
    proUsers?: number;
    adminUsers: number;
    totalActivePods: number;
  };
  users: AdminUserRecord[];
}

interface UserSubmissionRecord {
  submissionId: string;
  problemSlug: string;
  status: string;
  verdict: string | null;
  createdAt: string;
}

interface AdminUserDetailPayload {
  userId: string;
  existsInDatabase: boolean;
  username: string | null;
  name: string | null;
  email: string | null;
  imageUrl: string | null;
  role: string | null;
  isMLCodeUser: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
  stats: {
    totalSubmissions: number;
    acceptedSubmissions: number;
    acceptanceRate: number;
    solvedProblemsCount: number;
    attemptedProblemsCount: number;
    solvedSlugs: string[];
    attemptedSlugs: string[];
  };
  activeSessions: AdminUserActiveSession[];
  recentSubmissions: UserSubmissionRecord[];
}

type UserQuickFilter =
  | "ALL"
  | "PRO"
  | "MEMBERS"
  | "ACTIVE_PODS"
  | "SUBMITTERS"
  | "ADMINS";

const FILTER_OPTIONS: { id: UserQuickFilter; label: string }[] = [
  { id: "ALL", label: "All Users" },
  { id: "PRO", label: "Pro Members" },
  { id: "MEMBERS", label: "Members" },
  { id: "ACTIVE_PODS", label: "Active Pods" },
  { id: "SUBMITTERS", label: "With Submissions" },
  { id: "ADMINS", label: "Admins" },
];

function formatDateValue(value: number | string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTimeValue(value: number | string | null | undefined) {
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

function getInitials(name: string | null, username: string | null, userId: string) {
  const source = (name || username || userId).trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function getSubmissionBadgeClass(status: string) {
  switch (status) {
    case "ACCEPTED":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/25";
    case "ATTEMPTED":
      return "bg-amber-500/10 text-amber-400 border-amber-500/25";
    case "FAILED":
      return "bg-rose-500/10 text-rose-400 border-rose-500/25";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export default function AdminUsers() {
  const [searchQuery, setSearchQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<UserQuickFilter>("ALL");
  const [usersPage, setUsersPage] = useState(1);
  const [modalSubmissionsPage, setModalSubmissionsPage] = useState(1);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetails, setUserDetails] =
    useState<AdminUserDetailPayload | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const detailRequestSeq = useRef(0);

  const [confirmSessionId, setConfirmSessionId] = useState<string | null>(null);
  const [terminatingSessionId, setTerminatingSessionId] = useState<string | null>(
    null,
  );

  const [{ data, loading, error }, refetch] = useAxios<{
    success: boolean;
    data: AdminUsersResponse;
    message?: string;
  }>(
    {
      url: "/admin/users",
    },
    { useCache: false, autoCancel: false },
  );

  const loadUserDetails = async (userId: string) => {
    const seq = ++detailRequestSeq.current;
    setSelectedUserId(userId);
    setModalSubmissionsPage(1);
    setUserDetails(null);
    setDetailsError(null);
    setDetailsLoading(true);

    try {
      const response = await axiosInstance.get(
        `/admin/users/${encodeURIComponent(userId)}`,
      );
      if (seq !== detailRequestSeq.current) return;

      if (response.status >= 400 || response.data?.success === false) {
        setDetailsError(
          response.data?.message ?? "Failed to fetch user details",
        );
      } else {
        setUserDetails(response.data?.data ?? null);
      }
    } catch (err) {
      if (seq !== detailRequestSeq.current) return;
      setDetailsError(getApiErrorMessage(err, "Unable to fetch user details."));
    } finally {
      if (seq === detailRequestSeq.current) {
        setDetailsLoading(false);
      }
    }
  };

  const handleTerminatePod = async () => {
    if (!confirmSessionId) return;
    const sessionId = confirmSessionId;
    setTerminatingSessionId(sessionId);

    try {
      const response = await axiosInstance.delete(
        `/admin/analytics/pod/${encodeURIComponent(sessionId)}`,
      );
      if (response.status >= 400 || response.data?.success === false) {
        toast.error(response.data?.message ?? "Failed to terminate notebook");
        return;
      }

      toast.success(`Terminated notebook session ${sessionId}`);
      setConfirmSessionId(null);
      await refetch().catch(() => {});
      if (selectedUserId) {
        await loadUserDetails(selectedUserId);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to terminate notebook"));
    } finally {
      setTerminatingSessionId(null);
    }
  };

  if (loading && !data) {
    return <Loader />;
  }

  const payload = data?.data;
  if (error || !data || data.success === false || !payload) {
    const message =
      data?.message ||
      getApiErrorMessage(error, "Unable to load users overview.");
    return (
      <div className="py-6">
        <ErrorState
          title="Failed to load users"
          message={message}
          onRetry={() => {
            refetch().catch(() => {});
          }}
        />
      </div>
    );
  }

  const { summary, users } = payload;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredUsers = users.filter((u) => {
    const tierInfo = getMembershipTierInfo(u.role);
    if (quickFilter === "PRO" && tierInfo.tier !== "pro") return false;
    if (quickFilter === "MEMBERS" && tierInfo.tier !== "member") return false;
    if (quickFilter === "ACTIVE_PODS" && u.activePodsCount === 0) return false;
    if (quickFilter === "ADMINS" && tierInfo.tier !== "admin") return false;
    if (quickFilter === "SUBMITTERS" && u.totalSubmissions === 0) return false;

    if (!normalizedQuery) return true;
    return (
      u.userId.toLowerCase().includes(normalizedQuery) ||
      (u.username ?? "").toLowerCase().includes(normalizedQuery) ||
      (u.name ?? "").toLowerCase().includes(normalizedQuery) ||
      (u.email ?? "").toLowerCase().includes(normalizedQuery)
    );
  });

  const paginatedUsers = paginateItems(filteredUsers, usersPage, 15);
  const paginatedModalSubmissions = paginateItems(
    userDetails?.recentSubmissions ?? [],
    modalSubmissionsPage,
    10,
  );

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border bg-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription>Total Registered Users</CardDescription>
            <Users className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalUsers}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {summary.adminUsers} admin{summary.adminUsers === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription>Users With Active Pods</CardDescription>
            <Activity className="size-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summary.activeSessionUsers}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {summary.totalActivePods} live notebook container
              {summary.totalActivePods === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription>Active Submitters</CardDescription>
            <CheckCircle2 className="size-4 text-sky-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.submittingUsers}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Users with ≥ 1 submission
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardDescription>Pro Members</CardDescription>
            <Crown className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.proUsers ?? 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Multi-notebook access
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Refresh */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, @username, email, or user ID..."
              className="pl-9 bg-card border-border"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_OPTIONS.map((option) => {
              const active = quickFilter === option.id;
              return (
                <Button
                  key={option.id}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  onClick={() => setQuickFilter(option.id)}
                  className={`cursor-pointer text-xs font-medium ${
                    active
                      ? "bg-primary text-primary-foreground hover:bg-primary/90"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {option.label}
                </Button>
              );
            })}
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => {
            refetch().catch(() => {});
          }}
          className="cursor-pointer gap-2 self-start lg:self-auto border-border bg-card"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Users Table */}
      <Card className="border-border bg-card overflow-hidden">
        <CardHeader className="border-b border-border pb-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">Registered Users</CardTitle>
              <CardDescription>
                Click any user to inspect profile metadata, active notebooks,
                and submission history.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="font-mono">
              {filteredUsers.length} / {users.length}
            </Badge>
          </div>
        </CardHeader>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead>User</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>User ID</TableHead>
                <TableHead>Solved / Attempted</TableHead>
                <TableHead>Submissions</TableHead>
                <TableHead>Notebooks</TableHead>
                <TableHead>Last Sign-In</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    No users match the current search or filter.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedUsers.items.map((user) => {
                  const tierInfo = getMembershipTierInfo(user.role);
                  return (
                    <TableRow
                      key={user.userId}
                      onClick={() => {
                        loadUserDetails(user.userId);
                      }}
                      className="border-border cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell>
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <Avatar className="size-9 border border-border">
                            <AvatarImage
                              src={user.imageUrl ?? undefined}
                              alt={user.name ?? user.username ?? user.userId}
                            />
                            <AvatarFallback className="text-xs bg-primary/15 text-primary">
                              {getInitials(
                                user.name,
                                user.username,
                                user.userId,
                              )}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">
                              {user.name ?? user.username ?? "Unknown User"}
                            </div>
                            <div className="text-xs text-muted-foreground truncate">
                              {user.username ? `@${user.username}` : ""}
                              {user.username && user.email ? " · " : ""}
                              {user.email ?? (user.username ? "" : "No email")}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={`text-xs font-semibold ${tierInfo.badgeClass}`}
                        >
                          {tierInfo.label}
                        </Badge>
                      </TableCell>

                    <TableCell className="font-mono text-xs text-muted-foreground max-w-[160px] truncate">
                      {user.userId}
                    </TableCell>

                    <TableCell>
                      <div className="text-sm font-medium text-foreground">
                        {user.solvedProblems}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          / {user.attemptedProblems}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="text-sm">
                        <span className="font-medium">
                          {user.totalSubmissions}
                        </span>
                        {user.totalSubmissions > 0 && (
                          <span className="text-xs text-muted-foreground ml-1.5">
                            ({user.acceptanceRate}%)
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      {user.activePodsCount > 0 ? (
                        <Badge
                          variant="outline"
                          className="bg-emerald-500/10 text-emerald-400 border-emerald-500/25 gap-1"
                        >
                          <span className="size-1.5 rounded-full bg-emerald-400" />
                          {user.activePodsCount} active
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Idle
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateValue(user.lastSignInAt ?? user.createdAt)}
                    </TableCell>

                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="cursor-pointer gap-1.5 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            loadUserDetails(user.userId);
                          }}
                        >
                          <Eye className="size-3.5" />
                          Inspect
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        <TablePagination
          page={paginatedUsers.page}
          totalPages={paginatedUsers.totalPages}
          totalItems={paginatedUsers.totalItems}
          startIndex={paginatedUsers.startIndex}
          endIndex={paginatedUsers.endIndex}
          onPageChange={setUsersPage}
          itemLabel="users"
          className="px-4 py-3 border-t border-border"
        />
      </Card>

      {/* User Detail Dialog */}
      <Dialog
        open={selectedUserId !== null}
        onOpenChange={(open) => {
          if (!open) {
            detailRequestSeq.current += 1;
            setSelectedUserId(null);
            setUserDetails(null);
            setDetailsError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto border-border bg-card p-6 sm:p-7 gap-6">
          <DialogHeader className="pr-8 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <DialogTitle className="text-xl font-bold tracking-tight">
                User Details
              </DialogTitle>
              {userDetails && (
                <Badge
                  variant="outline"
                  className={`text-xs font-semibold ${getMembershipTierInfo(userDetails.role).badgeClass}`}
                >
                  {getMembershipTierInfo(userDetails.role).label}
                </Badge>
              )}
            </div>
            <DialogDescription className="font-mono text-xs text-muted-foreground break-all">
              ID: {selectedUserId}
            </DialogDescription>
          </DialogHeader>

          {detailsLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <Spinner className="size-6" />
              <p className="text-xs text-muted-foreground">
                Loading user telemetry...
              </p>
            </div>
          ) : detailsError ? (
            <ErrorState
              compact
              title="Failed to load user details"
              message={detailsError}
              onRetry={
                selectedUserId
                  ? () => loadUserDetails(selectedUserId)
                  : undefined
              }
            />
          ) : userDetails ? (
            <div className="space-y-6">
              {/* Profile Card */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-border bg-background/50 p-5">
                <div className="flex items-center gap-4 min-w-0">
                  <Avatar className="size-14 border border-border shrink-0">
                    <AvatarImage
                      src={userDetails.imageUrl ?? undefined}
                      alt={userDetails.name ?? userDetails.userId}
                    />
                    <AvatarFallback className="bg-primary/15 text-primary text-base font-semibold">
                      {getInitials(
                        userDetails.name,
                        userDetails.username,
                        userDetails.userId,
                      )}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 space-y-1.5">
                    <div className="text-lg font-semibold text-foreground truncate">
                      {userDetails.name ??
                        userDetails.username ??
                        "Unknown User"}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {userDetails.username && (
                        <span className="font-medium text-foreground/80">
                          @{userDetails.username}
                        </span>
                      )}
                      {userDetails.email && (
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="size-3.5 text-muted-foreground/80" />
                          {userDetails.email}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground pt-0.5">
                      <span className="rounded bg-muted/60 px-2 py-0.5">
                        Max{" "}
                        {getMembershipTierInfo(userDetails.role).maxNotebooks}{" "}
                        notebook
                        {getMembershipTierInfo(userDetails.role).maxNotebooks ===
                        1
                          ? ""
                          : "s"}
                      </span>
                      <span className="rounded bg-muted/60 px-2 py-0.5">
                        Joined {formatDateValue(userDetails.createdAt)}
                      </span>
                      <span className="rounded bg-muted/60 px-2 py-0.5">
                        Last sign-in{" "}
                        {formatDateTimeValue(userDetails.lastSignInAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {userDetails.username && (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="cursor-pointer shrink-0 border-border bg-card hover:bg-muted/60 self-start sm:self-center"
                  >
                    <Link
                      href={`/user/${encodeURIComponent(userDetails.username)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Public Profile
                      <ExternalLink className="size-3.5 ml-1.5" />
                    </Link>
                  </Button>
                )}
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                <div className="rounded-xl border border-border bg-background/50 p-4">
                  <div className="text-xs font-medium text-muted-foreground">
                    Solved Problems
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-emerald-400 mt-1">
                    {userDetails.stats.solvedProblemsCount}
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-background/50 p-4">
                  <div className="text-xs font-medium text-muted-foreground">
                    Attempted Problems
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-foreground mt-1">
                    {userDetails.stats.attemptedProblemsCount}
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-background/50 p-4">
                  <div className="text-xs font-medium text-muted-foreground">
                    Total Submissions
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-sky-400 mt-1">
                    {userDetails.stats.totalSubmissions}
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-background/50 p-4">
                  <div className="text-xs font-medium text-muted-foreground">
                    Acceptance Rate
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-primary mt-1">
                    {userDetails.stats.acceptanceRate}%
                  </div>
                </div>
              </div>

              {/* Active Notebook Sessions */}
              <div className="rounded-xl border border-border bg-background/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold flex items-center gap-2">
                    <Terminal className="size-4 text-primary" />
                    Active Notebook Sessions
                  </h4>
                  <Badge variant="secondary" className="font-mono text-xs">
                    {userDetails.activeSessions.length}
                  </Badge>
                </div>
                {userDetails.activeSessions.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">
                    No running notebook pods for this user.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {userDetails.activeSessions.map((session) => (
                      <div
                        key={session.sessionId ?? session.podName}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-foreground">
                              {session.problem ?? "Unknown problem"}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-xs bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                            >
                              {session.currentStatus ?? "Running"}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground font-mono">
                            <span className="truncate max-w-[260px]">
                              {session.sessionId}
                            </span>
                            {(session.cpuMillicores !== null ||
                              session.memoryMiB !== null) && (
                              <span className="inline-flex items-center gap-1.5">
                                <Cpu className="size-3.5 text-primary" />
                                {session.cpuMillicores ?? "—"}m /{" "}
                                {session.memoryMiB ?? "—"} MiB
                              </span>
                            )}
                          </div>
                        </div>

                        {session.sessionId && (
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="cursor-pointer border-border text-xs"
                            >
                              <Link
                                href={getFullAPIURL(
                                  `/notebook/${session.sessionId}/lab`,
                                )}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Open Session
                                <ExternalLink className="size-3 ml-1.5" />
                              </Link>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              className="cursor-pointer text-xs gap-1.5"
                              onClick={() =>
                                setConfirmSessionId(session.sessionId ?? null)
                              }
                            >
                              <PowerOff className="size-3" />
                              Terminate
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Submissions */}
              <div className="rounded-xl border border-border bg-background/40 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
                  <h4 className="text-sm font-semibold">Recent Submissions</h4>
                  <Badge variant="secondary" className="font-mono text-xs">
                    {userDetails.recentSubmissions.length}
                  </Badge>
                </div>
                {userDetails.recentSubmissions.length === 0 ? (
                  <p className="text-xs text-muted-foreground px-4 py-5 text-center">
                    No submissions recorded for this user.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-border hover:bg-transparent">
                          <TableHead className="px-4 py-2.5 text-xs">
                            Problem
                          </TableHead>
                          <TableHead className="px-4 py-2.5 text-xs">
                            Status
                          </TableHead>
                          <TableHead className="px-4 py-2.5 text-xs">
                            Verdict
                          </TableHead>
                          <TableHead className="px-4 py-2.5 text-xs text-right">
                            Submitted
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedModalSubmissions.items.map((sub) => (
                          <TableRow
                            key={sub.submissionId}
                            className="border-border hover:bg-muted/30"
                          >
                            <TableCell className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                              <Link
                                href={`/problems/${encodeURIComponent(sub.problemSlug)}?tab=question`}
                                target="_blank"
                                rel="noreferrer"
                                className="hover:text-primary hover:underline"
                              >
                                {sub.problemSlug}
                              </Link>
                            </TableCell>
                            <TableCell className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getSubmissionBadgeClass(sub.status)}`}
                              >
                                {sub.status}
                              </span>
                            </TableCell>
                            <TableCell
                              className="px-4 py-3 text-xs text-muted-foreground max-w-[260px] truncate"
                              title={sub.verdict ?? ""}
                            >
                              {sub.verdict ?? "—"}
                            </TableCell>
                            <TableCell className="px-4 py-3 text-xs text-muted-foreground text-right whitespace-nowrap font-mono">
                              {formatDateTimeValue(sub.createdAt)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <TablePagination
                      page={paginatedModalSubmissions.page}
                      totalPages={paginatedModalSubmissions.totalPages}
                      totalItems={paginatedModalSubmissions.totalItems}
                      startIndex={paginatedModalSubmissions.startIndex}
                      endIndex={paginatedModalSubmissions.endIndex}
                      onPageChange={setModalSubmissionsPage}
                      itemLabel="submissions"
                      className="px-4 py-3 border-t border-border"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Terminate Session Confirmation */}
      <AlertDialog
        open={confirmSessionId !== null}
        onOpenChange={(open) => {
          if (!open && !terminatingSessionId) {
            setConfirmSessionId(null);
          }
        }}
      >
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Terminate Notebook Session?</AlertDialogTitle>
            <AlertDialogDescription>
              This will immediately stop and delete Kubernetes pod session{" "}
              <span className="font-mono text-foreground">
                {confirmSessionId}
              </span>
              . Unsaved in-memory notebook state may be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={terminatingSessionId !== null}
              className="cursor-pointer"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={terminatingSessionId !== null}
              onClick={(e) => {
                e.preventDefault();
                handleTerminatePod();
              }}
              className="bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
            >
              {terminatingSessionId ? (
                <>
                  <Spinner className="size-4 mr-2" />
                  Terminating...
                </>
              ) : (
                "Terminate Session"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
