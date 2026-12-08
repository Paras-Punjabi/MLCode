"use client";

import { useMemo, useState } from "react";
import { Submission } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import ErrorState from "@/components/ErrorState";
import Loader from "@/components/Loader";
import TablePagination, { paginateItems } from "@/components/TablePagination";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  FileCode2,
  HelpCircle,
  Inbox,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

type StatusFilter = "ALL" | "ACCEPTED" | "ATTEMPTED" | "PENDING" | "FAILED";

interface StatusMeta {
  label: string;
  badgeClass: string;
  calloutClass: string;
  dotClass: string;
  icon: React.ReactNode;
}

const STATUS_META: Record<string, StatusMeta> = {
  ACCEPTED: {
    label: "Accepted",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-500 dark:text-emerald-400",
    calloutClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
    icon: <CheckCircle2 className="size-3.5 shrink-0" />,
  },
  ATTEMPTED: {
    label: "Attempted",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    calloutClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
    icon: <Clock className="size-3.5 shrink-0" />,
  },
  PENDING: {
    label: "Pending",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400",
    calloutClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500 animate-pulse",
    icon: <Loader2 className="size-3.5 shrink-0 animate-spin" />,
  },
  FAILED: {
    label: "Failed",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    calloutClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300",
    dotClass: "bg-rose-500",
    icon: <XCircle className="size-3.5 shrink-0" />,
  },
};

const FALLBACK_STATUS_META: StatusMeta = {
  label: "Unknown",
  badgeClass: "border-border bg-muted text-muted-foreground",
  calloutClass: "border-border bg-muted/60 text-foreground",
  dotClass: "bg-muted-foreground",
  icon: <HelpCircle className="size-3.5 shrink-0" />,
};

function getStatusMeta(status?: string): StatusMeta {
  if (!status) return FALLBACK_STATUS_META;
  return STATUS_META[status.toUpperCase()] ?? {
    ...FALLBACK_STATUS_META,
    label: status,
  };
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(diffSeconds) || diffSeconds < 0) return "";
  if (diffSeconds < 60) return "Just now";
  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return "";
}

function formatStructuredPayload(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

function CodeBlock({ label, value }: { label: string; value?: string }) {
  const [copied, setCopied] = useState(false);

  if (!value) return null;

  const formatted = formatStructuredPayload(value);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer gap-1.5"
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-emerald-500" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" />
              <span>Copy</span>
            </>
          )}
        </Button>
      </div>
      <pre className="max-h-56 overflow-auto rounded-xl border border-border bg-background/80 px-4 py-3 text-xs sm:text-sm font-mono whitespace-pre-wrap break-words leading-relaxed text-foreground">
        {formatted}
      </pre>
    </div>
  );
}

interface SubmissionDetailsProps {
  submissions: Submission[];
  loading?: boolean;
  refreshing?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  onGoToStatement?: () => void;
}

const FILTER_OPTIONS: { key: StatusFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "ATTEMPTED", label: "Attempted" },
  { key: "PENDING", label: "Pending" },
  { key: "FAILED", label: "Failed" },
];

const SubmissionDetails = ({
  submissions,
  loading = false,
  refreshing = false,
  error = null,
  onRefresh,
  onGoToStatement,
}: SubmissionDetailsProps) => {
  const [selectedEntry, setSelectedEntry] = useState<{
    submission: Submission;
    attemptNumber: number;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState(1);

  const SUBMISSIONS_PAGE_SIZE = 10;

  const stats = useMemo(() => {
    let accepted = 0;
    let attempted = 0;
    let pending = 0;
    let failed = 0;

    for (const sub of submissions) {
      const normalized = (sub.status || "").toUpperCase();
      if (normalized === "ACCEPTED") accepted++;
      else if (normalized === "ATTEMPTED") attempted++;
      else if (normalized === "PENDING") pending++;
      else if (normalized === "FAILED") failed++;
    }

    const total = submissions.length;

    return { total, accepted, attempted, pending, failed };
  }, [submissions]);

  const indexedSubmissions = useMemo(
    () =>
      submissions.map((submission, idx) => ({
        submission,
        attemptNumber: submissions.length - idx,
      })),
    [submissions],
  );

  const filteredSubmissions = useMemo(() => {
    if (statusFilter === "ALL") return indexedSubmissions;
    return indexedSubmissions.filter(
      ({ submission }) =>
        (submission.status || "").toUpperCase() === statusFilter,
    );
  }, [indexedSubmissions, statusFilter]);

  const paginatedSubmissions = useMemo(
    () => paginateItems(filteredSubmissions, page, SUBMISSIONS_PAGE_SIZE),
    [filteredSubmissions, page],
  );

  const countByFilter: Record<StatusFilter, number> = {
    ALL: stats.total,
    ACCEPTED: stats.accepted,
    ATTEMPTED: stats.attempted,
    PENDING: stats.pending,
    FAILED: stats.failed,
  };

  if (loading && submissions.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8">
        <Loader />
      </div>
    );
  }

  if (error && submissions.length === 0) {
    return (
      <ErrorState
        compact
        title="Failed to load submissions"
        message={error}
        onRetry={onRefresh}
      />
    );
  }

  const selectedStatusMeta = selectedEntry
    ? getStatusMeta(selectedEntry.submission.status)
    : null;
  const hasComparisonBlocks = Boolean(
    selectedEntry?.submission.input ||
      selectedEntry?.submission.output ||
      selectedEntry?.submission.expected,
  );

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-semibold text-foreground tracking-tight">
            Submission History
          </h2>
          <Badge variant="secondary" className="font-mono text-xs">
            {stats.total} {stats.total === 1 ? "run" : "runs"}
          </Badge>
          {stats.pending > 0 && (
            <Badge
              variant="outline"
              className="border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400 gap-1.5 text-xs"
            >
              <Loader2 className="size-3 animate-spin" />
              Evaluating...
            </Badge>
          )}
        </div>

        {onRefresh && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={refreshing}
            className="self-start sm:self-auto cursor-pointer border-border bg-card hover:bg-muted/60 gap-2"
          >
            <RefreshCw
              className={cn("size-3.5", refreshing && "animate-spin")}
            />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </Button>
        )}
      </div>

      {error && submissions.length > 0 && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs sm:text-sm text-rose-500 flex items-center justify-between gap-3">
          <span>{error}</span>
          {onRefresh && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRefresh}
              className="h-7 px-2.5 text-xs cursor-pointer"
            >
              Retry
            </Button>
          )}
        </div>
      )}

      {submissions.length === 0 ? (
        <Card className="rounded-2xl border-border bg-card shadow-sm">
          <CardContent className="flex flex-col items-center justify-center gap-4 px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
              <Inbox className="size-6" />
            </div>
            <div className="space-y-1.5 max-w-md">
              <p className="text-base font-semibold text-foreground">
                No submissions yet
              </p>
              <p className="text-sm text-muted-foreground">
                Start a notebook session, run your model to generate predictions,
                and submit from the Problem Statement tab to view grading results
                here.
              </p>
            </div>
            {onGoToStatement && (
              <Button
                type="button"
                variant="secondary"
                onClick={onGoToStatement}
                className="cursor-pointer gap-2 mt-1"
              >
                <span>Go to Problem Statement</span>
                <ArrowRight className="size-4" />
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Filter Pills */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {FILTER_OPTIONS.map((option) => {
                const count = countByFilter[option.key];
                const isActive = statusFilter === option.key;
                if (option.key !== "ALL" && count === 0 && !isActive) {
                  return null;
                }
                return (
                  <Button
                    key={option.key}
                    type="button"
                    size="sm"
                    variant={isActive ? "default" : "outline"}
                    onClick={() => {
                      setStatusFilter(option.key);
                      setPage(1);
                    }}
                    className={cn(
                      "h-8 rounded-full px-3 text-xs font-medium cursor-pointer gap-1.5",
                      !isActive && "border-border bg-card hover:bg-muted/60",
                    )}
                  >
                    <span>{option.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.2 text-[11px] tabular-nums",
                        isActive
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {count}
                    </span>
                  </Button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              Click any submission to inspect details
            </p>
          </div>

          {filteredSubmissions.length === 0 ? (
            <Card className="rounded-2xl border-border bg-card">
              <CardContent className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
                <p className="text-sm font-medium text-foreground">
                  No submissions match this filter
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setStatusFilter("ALL")}
                  className="cursor-pointer border-border"
                >
                  Show all submissions
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="w-[90px] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Run
                      </TableHead>
                      <TableHead className="w-[240px] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Submitted
                      </TableHead>
                      <TableHead className="w-[150px] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Status
                      </TableHead>
                      <TableHead className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Verdict
                      </TableHead>
                      <TableHead className="w-[44px] px-4 py-3" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedSubmissions.items.map(
                      ({ submission: sub, attemptNumber }) => {
                        const meta = getStatusMeta(sub.status);
                        const rel = formatRelativeTime(sub.createdAt);
                        return (
                          <TableRow
                            key={sub.submissionId}
                            onClick={() =>
                              setSelectedEntry({
                                submission: sub,
                                attemptNumber,
                              })
                            }
                            className="border-border cursor-pointer hover:bg-muted/40 transition-colors group"
                          >
                            <TableCell className="px-5 py-4 font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                              #{attemptNumber}
                            </TableCell>
                            <TableCell className="px-5 py-4 text-sm tabular-nums">
                              <div className="flex flex-col">
                                <span className="font-medium text-foreground">
                                  {formatDate(sub.createdAt)}
                                </span>
                                {rel && (
                                  <span className="text-xs text-muted-foreground">
                                    {rel}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="px-5 py-4">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "inline-flex w-fit items-center gap-1.5 text-xs font-medium",
                                  meta.badgeClass,
                                )}
                              >
                                {meta.icon}
                                <span>{meta.label}</span>
                              </Badge>
                            </TableCell>
                            <TableCell className="px-5 py-4 text-sm text-foreground max-w-md truncate">
                              {sub.verdict || "—"}
                            </TableCell>
                            <TableCell className="px-4 py-4 text-right">
                              <ChevronRight className="size-4 text-muted-foreground/60 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                            </TableCell>
                          </TableRow>
                        );
                      },
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Card List */}
              <div className="md:hidden space-y-2.5">
                {paginatedSubmissions.items.map(
                  ({ submission: sub, attemptNumber }) => {
                  const meta = getStatusMeta(sub.status);
                  const rel = formatRelativeTime(sub.createdAt);
                  return (
                    <button
                      key={sub.submissionId}
                      type="button"
                      onClick={() =>
                        setSelectedEntry({ submission: sub, attemptNumber })
                      }
                      className="w-full text-left rounded-xl border border-border bg-card p-4 hover:bg-muted/40 transition-colors cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            #{attemptNumber}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "inline-flex items-center gap-1.5 text-xs font-medium",
                              meta.badgeClass,
                            )}
                          >
                            {meta.icon}
                            <span>{meta.label}</span>
                          </Badge>
                        </div>
                        <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                      </div>
                      <p className="text-sm font-medium text-foreground line-clamp-2">
                        {sub.verdict || "No verdict details"}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {rel ? `${rel} • ` : ""}
                        {formatDate(sub.createdAt)}
                      </p>
                    </button>
                  );
                })}
              </div>

              <TablePagination
                page={paginatedSubmissions.page}
                totalPages={paginatedSubmissions.totalPages}
                totalItems={paginatedSubmissions.totalItems}
                startIndex={paginatedSubmissions.startIndex}
                endIndex={paginatedSubmissions.endIndex}
                onPageChange={setPage}
                itemLabel="submissions"
              />
            </>
          )}
        </>
      )}

      {/* Detail Dialog */}
      <Dialog
        open={!!selectedEntry}
        onOpenChange={(open) => {
          if (!open) setSelectedEntry(null);
        }}
      >
        <DialogContent className="max-w-2xl p-0 gap-0 border-border bg-card text-foreground overflow-hidden">
          {selectedEntry && selectedStatusMeta && (
            <>
              <DialogHeader className="px-6 pt-6 pb-4 space-y-2 text-left">
                <div className="flex flex-wrap items-center gap-2.5 pr-6">
                  <DialogTitle className="text-base sm:text-lg font-semibold text-foreground">
                    Submission #{selectedEntry.attemptNumber}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={cn(
                      "inline-flex items-center gap-1.5 text-xs font-medium",
                      selectedStatusMeta.badgeClass,
                    )}
                  >
                    {selectedStatusMeta.icon}
                    <span>{selectedStatusMeta.label}</span>
                  </Badge>
                </div>
                <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    Submitted {formatDate(selectedEntry.submission.createdAt)}
                  </span>
                  <span className="hidden sm:inline">•</span>
                  <span className="font-mono text-[11px]">
                    ID: {selectedEntry.submission.submissionId.slice(0, 8)}
                  </span>
                </DialogDescription>
              </DialogHeader>

              <Separator className="bg-border" />

              <ScrollArea className="max-h-[65vh]">
                <div className="px-6 py-5 space-y-5">
                  {selectedEntry.submission.verdict && (
                    <div
                      className={cn(
                        "rounded-xl border px-4 py-3 text-sm flex items-start gap-3",
                        selectedStatusMeta.calloutClass,
                      )}
                    >
                      <div className="mt-0.5">{selectedStatusMeta.icon}</div>
                      <span className="leading-relaxed">
                        {selectedEntry.submission.verdict}
                      </span>
                    </div>
                  )}

                  {hasComparisonBlocks ? (
                    <div className="grid gap-4">
                      <CodeBlock
                        label="Input"
                        value={selectedEntry.submission.input}
                      />
                      <CodeBlock
                        label="Your Output"
                        value={selectedEntry.submission.output}
                      />
                      <CodeBlock
                        label="Expected Output"
                        value={selectedEntry.submission.expected}
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border bg-muted/30 px-4 py-5 flex items-center gap-3 text-sm text-muted-foreground">
                      <FileCode2 className="size-5 shrink-0 text-muted-foreground" />
                      <span>
                        {(selectedEntry.submission.status || "").toUpperCase() ===
                        "ACCEPTED"
                          ? "All evaluation test cases passed within tolerance."
                          : (selectedEntry.submission.status || "").toUpperCase() ===
                              "PENDING"
                            ? "This submission is currently queued for evaluation. Results update automatically."
                            : "No individual test case comparison data was recorded for this run."}
                      </span>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SubmissionDetails;
