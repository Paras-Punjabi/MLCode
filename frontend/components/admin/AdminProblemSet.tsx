"use client";

import { useState } from "react";
import Link from "next/link";
import useAxios from "@/hooks/useAxios";
import { type Problem } from "@/lib/types";
import { useSearchParams, useRouter } from "next/navigation";
import Loader from "@/components/Loader";
import CreateProblem from "@/components/CreateProblemForm";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from "@/components/ui/pagination";
import {
  Edit2,
  ExternalLink,
  FolderKanban,
  Layers,
  List,
  Plus,
  RefreshCw,
  Search,
  Tag,
  X,
} from "lucide-react";
import axiosInstance from "@/configs/axios.config";
import { toast } from "sonner";
import { cn, getApiErrorMessage } from "@/lib/utils";

type DifficultyCategory = "ALL" | "EASY" | "MEDIUM" | "HARD";
type GroupByMode = "list" | "difficulty" | "topic";

const DIFFICULTY_CATEGORIES: Array<{
  key: DifficultyCategory;
  label: string;
  accentClass: string;
  badgeClass: string;
}> = [
  {
    key: "ALL",
    label: "All Categories",
    accentClass: "text-primary",
    badgeClass: "border-primary/30 bg-primary/10 text-primary",
  },
  {
    key: "EASY",
    label: "Easy",
    accentClass: "text-emerald-400",
    badgeClass: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
  },
  {
    key: "MEDIUM",
    label: "Medium",
    accentClass: "text-amber-400",
    badgeClass: "text-amber-400 bg-amber-500/10 border-amber-500/25",
  },
  {
    key: "HARD",
    label: "Hard",
    accentClass: "text-rose-400",
    badgeClass: "text-rose-400 bg-rose-500/10 border-rose-500/25",
  },
];

const getDifficultyColor = (problemLevel: string) => {
  switch (problemLevel) {
    case "EASY":
      return "text-emerald-400 bg-emerald-500/10 border-emerald-500/25";
    case "MEDIUM":
      return "text-amber-400 bg-amber-500/10 border-amber-500/25";
    case "HARD":
      return "text-rose-400 bg-rose-500/10 border-rose-500/25";
    default:
      return "text-muted-foreground bg-muted border-border";
  }
};

function parseTags(problemTags?: string): string[] {
  return (problemTags ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

interface ProblemTableProps {
  problems: Problem[];
  selectedTag: string;
  onSelectTag: (tag: string) => void;
  onEdit: (problem: Problem) => void;
  emptyMessage: string;
}

function ProblemTable({
  problems,
  selectedTag,
  onSelectTag,
  onEdit,
  emptyMessage,
}: ProblemTableProps) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="border-border hover:bg-transparent">
            <TableHead className="w-20 px-4">#</TableHead>
            <TableHead className="px-4">Problem Name</TableHead>
            <TableHead className="px-4">Slug</TableHead>
            <TableHead className="px-4">Difficulty</TableHead>
            <TableHead className="px-4">Topics / Tags</TableHead>
            <TableHead className="px-4 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {problems.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={6}
                className="py-12 text-center text-sm text-muted-foreground"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            problems.map((problem) => {
              const tags = parseTags(problem.problemTags);
              return (
                <TableRow
                  key={problem.problemSlug}
                  className="border-border hover:bg-muted/30"
                >
                  <TableCell className="px-4 font-mono text-xs text-muted-foreground">
                    #{problem.problemNumber}
                  </TableCell>
                  <TableCell className="px-4 font-medium">
                    {problem.problemName}
                  </TableCell>
                  <TableCell className="px-4 font-mono text-xs text-muted-foreground">
                    {problem.problemSlug}
                  </TableCell>
                  <TableCell className="px-4">
                    <Badge
                      variant="outline"
                      className={getDifficultyColor(problem.problemLevel)}
                    >
                      {problem.problemLevel}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4">
                    <div className="flex flex-wrap gap-1.5">
                      {tags.length === 0 ? (
                        <span className="text-xs text-muted-foreground">
                          Uncategorized
                        </span>
                      ) : (
                        tags.map((tag) => {
                          const normalized = tag.toUpperCase();
                          const isSelected = selectedTag === normalized;
                          return (
                            <Badge
                              key={tag}
                              variant={isSelected ? "default" : "secondary"}
                              onClick={() =>
                                onSelectTag(isSelected ? "ALL" : normalized)
                              }
                              className={cn(
                                "text-[10px] uppercase cursor-pointer transition-colors",
                                isSelected
                                  ? "bg-primary text-primary-foreground"
                                  : "hover:bg-primary/20 hover:text-primary",
                              )}
                            >
                              {tag}
                            </Badge>
                          );
                        })
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="cursor-pointer"
                        aria-label={`Open ${problem.problemName}`}
                      >
                        <Link
                          href={`/problems/${encodeURIComponent(problem.problemSlug)}?tab=question`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <ExternalLink className="h-4 w-4 text-muted-foreground" />
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="cursor-pointer"
                        aria-label={`Edit ${problem.problemName}`}
                        onClick={() => onEdit(problem)}
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export default function AdminProblemSet() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const page = Math.max(1, parseInt(searchParams.get("page") as string) || 1);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProblem, setEditingProblem] = useState<Problem | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [difficultyFilter, setDifficultyFilter] =
    useState<DifficultyCategory>("ALL");
  const [selectedTag, setSelectedTag] = useState<string>("ALL");
  const [groupBy, setGroupBy] = useState<GroupByMode>("list");

  const [{ data, loading, error }, refetch] = useAxios(
    {
      url: "/services/problems",
      params: { page },
    },
    { useCache: false, autoCancel: false },
  );

  const goToPage = (targetPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "problemset");
    params.set("page", String(targetPage));
    router.push(`/admin?${params.toString()}`);
  };

  if (loading && !data) {
    return <Loader />;
  }

  if (error || (data && data.success === false && !data.data)) {
    return (
      <div className="p-8 flex flex-col items-center justify-center gap-4 text-center">
        <p className="text-lg font-medium text-rose-400">
          Failed to load problems
        </p>
        <p className="text-sm text-muted-foreground max-w-md">
          {data?.message ||
            getApiErrorMessage(
              error,
              "Unable to reach the server. Please try again.",
            )}
        </p>
        <Button
          variant="secondary"
          className="cursor-pointer"
          onClick={() => {
            refetch().catch(() => {});
          }}
        >
          Retry
        </Button>
      </div>
    );
  }

  const totalPages = data?.pagination?.total_pages || 1;
  const problems: Problem[] = Array.isArray(data?.data) ? data.data : [];
  const totalProblems: number =
    data?.pagination?.total_items ??
    data?.pagination?.total_problems ??
    problems.length;

  const handleCreate = () => {
    setEditingProblem(null);
    setIsDialogOpen(true);
  };

  const handleEdit = (problem: Problem) => {
    setEditingProblem(problem);
    setIsDialogOpen(true);
  };

  const onSubmitForm = async ({
    form,
    files,
  }: {
    form: {
      problemSlug: string;
      problemName: string;
      problemDesc: string;
      problemTags: string;
      problemLevel: string;
    };
    files: { datasets: File[]; answers: File[] };
  }) => {
    const formData = new FormData();

    Object.keys(form).forEach((key) => {
      formData.append(key, form[key as keyof typeof form]);
    });

    files.datasets.forEach((file) => {
      formData.append("datasets", file);
    });
    files.answers.forEach((file) => {
      formData.append("answers", file);
    });

    try {
      if (editingProblem) {
        const response = await axiosInstance.put(`/admin/problem`, formData, {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        });
        if (response.data?.success) {
          toast.success(
            response.data?.message || "Problem updated successfully",
          );
        } else {
          toast.error(response.data?.message || "Failed to update problem");
          return;
        }
      } else {
        const response = await axiosInstance.post("/admin/problem", formData, {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        });
        if (response.data?.success) {
          toast.success(
            response.data?.message || "Problem created successfully",
          );
        } else {
          toast.error(response.data?.message || "Failed to create problem");
          return;
        }
      }
      setIsDialogOpen(false);
      refetch().catch(() => {});
    } catch (err) {
      console.error("Error submitting problem:", err);
      toast.error(
        getApiErrorMessage(err, "An error occurred while saving the problem"),
      );
    }
  };

  const difficultyCounts: Record<DifficultyCategory, number> = {
    ALL: problems.length,
    EASY: problems.filter((p) => p.problemLevel === "EASY").length,
    MEDIUM: problems.filter((p) => p.problemLevel === "MEDIUM").length,
    HARD: problems.filter((p) => p.problemLevel === "HARD").length,
  };

  const tagCountsMap = new Map<string, number>();
  for (const problem of problems) {
    const uniqueForProblem = new Set(
      parseTags(problem.problemTags).map((t) => t.toUpperCase()),
    );
    uniqueForProblem.forEach((tag) => {
      tagCountsMap.set(tag, (tagCountsMap.get(tag) ?? 0) + 1);
    });
  }
  const availableTags = Array.from(tagCountsMap.entries()).sort((a, b) =>
    a[0].localeCompare(b[0]),
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredProblems = problems.filter((problem) => {
    if (
      difficultyFilter !== "ALL" &&
      problem.problemLevel !== difficultyFilter
    ) {
      return false;
    }

    const problemTagKeys = parseTags(problem.problemTags).map((t) =>
      t.toUpperCase(),
    );
    if (selectedTag !== "ALL" && !problemTagKeys.includes(selectedTag)) {
      return false;
    }

    if (!normalizedSearch) return true;
    return (
      problem.problemName.toLowerCase().includes(normalizedSearch) ||
      problem.problemSlug.toLowerCase().includes(normalizedSearch) ||
      String(problem.problemNumber).includes(normalizedSearch) ||
      (problem.problemTags ?? "").toLowerCase().includes(normalizedSearch)
    );
  });

  const hasActiveFilters =
    difficultyFilter !== "ALL" ||
    selectedTag !== "ALL" ||
    normalizedSearch.length > 0;

  const clearFilters = () => {
    setSearchQuery("");
    setDifficultyFilter("ALL");
    setSelectedTag("ALL");
  };

  const topicGroups = (() => {
    const groups = new Map<string, Problem[]>();
    for (const problem of filteredProblems) {
      const tags = parseTags(problem.problemTags);
      if (tags.length === 0) {
        const list = groups.get("Uncategorized") ?? [];
        list.push(problem);
        groups.set("Uncategorized", list);
      } else {
        const uniqueTags = new Set(tags.map((t) => t.toUpperCase()));
        uniqueTags.forEach((tag) => {
          const list = groups.get(tag) ?? [];
          list.push(problem);
          groups.set(tag, list);
        });
      }
    }
    return Array.from(groups.entries()).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
  })();

  const difficultyGroups = (["EASY", "MEDIUM", "HARD"] as const)
    .map((level) => ({
      level,
      items: filteredProblems.filter((p) => p.problemLevel === level),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight">
              Admin Problems
            </h2>
            <Badge variant="secondary" className="tabular-nums font-mono">
              {totalProblems} total
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Create, categorize, edit, and manage problems and datasets for the
            platform.
          </p>
        </div>
        <div className="flex items-center gap-2">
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
              className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button onClick={handleCreate} className="cursor-pointer">
            <Plus className="mr-2 h-4 w-4" /> New Problem
          </Button>
        </div>
      </div>

      {/* Difficulty Category Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {DIFFICULTY_CATEGORIES.map(({ key, label, accentClass, badgeClass }) => {
          const active = difficultyFilter === key;
          const count = difficultyCounts[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => setDifficultyFilter(key)}
              className={cn(
                "text-left rounded-xl border bg-card p-4 transition-all cursor-pointer",
                active
                  ? "border-primary ring-1 ring-primary/40 bg-primary/5"
                  : "border-border hover:border-primary/40 hover:bg-muted/20",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {label}
                </span>
                <Badge variant="outline" className={`text-[10px] ${badgeClass}`}>
                  {key}
                </Badge>
              </div>
              <div className={cn("text-2xl font-bold mt-2 tabular-nums", accentClass)}>
                {count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Search, Topic Filter & Grouping Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, #number, slug, or tag..."
              className="pl-9 bg-card border-border"
            />
          </div>

          <Select
            value={selectedTag}
            onValueChange={(value) => setSelectedTag(value)}
          >
            <SelectTrigger className="w-full sm:w-[220px] bg-card border-border cursor-pointer">
              <Tag className="size-3.5 mr-2 text-muted-foreground shrink-0" />
              <SelectValue placeholder="Filter by topic" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Topics</SelectItem>
              {availableTags.map(([tag, count]) => (
                <SelectItem key={tag} value={tag}>
                  {tag} ({count})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={clearFilters}
              className="cursor-pointer gap-1.5 text-muted-foreground hover:text-foreground self-start sm:self-center"
            >
              <X className="size-3.5" />
              Clear
            </Button>
          )}
        </div>

        {/* View / Grouping Switcher */}
        <div className="inline-flex items-center rounded-lg border border-border bg-card p-1 self-start lg:self-auto">
          <Button
            type="button"
            size="sm"
            variant={groupBy === "list" ? "default" : "ghost"}
            onClick={() => setGroupBy("list")}
            className={cn(
              "cursor-pointer gap-1.5 h-7 px-2.5 text-xs",
              groupBy === "list" && "bg-primary text-primary-foreground",
            )}
          >
            <List className="size-3.5" />
            List
          </Button>
          <Button
            type="button"
            size="sm"
            variant={groupBy === "difficulty" ? "default" : "ghost"}
            onClick={() => setGroupBy("difficulty")}
            className={cn(
              "cursor-pointer gap-1.5 h-7 px-2.5 text-xs",
              groupBy === "difficulty" && "bg-primary text-primary-foreground",
            )}
          >
            <Layers className="size-3.5" />
            By Difficulty
          </Button>
          <Button
            type="button"
            size="sm"
            variant={groupBy === "topic" ? "default" : "ghost"}
            onClick={() => setGroupBy("topic")}
            className={cn(
              "cursor-pointer gap-1.5 h-7 px-2.5 text-xs",
              groupBy === "topic" && "bg-primary text-primary-foreground",
            )}
          >
            <FolderKanban className="size-3.5" />
            By Topic
          </Button>
        </div>
      </div>

      {/* Categorized Content Views */}
      {groupBy === "list" && (
        <Card className="overflow-hidden border-border bg-card shadow-sm p-0 gap-0">
          <ProblemTable
            problems={filteredProblems}
            selectedTag={selectedTag}
            onSelectTag={setSelectedTag}
            onEdit={handleEdit}
            emptyMessage={
              hasActiveFilters
                ? "No problems match the current search or category filters."
                : 'No problems found. Click "New Problem" to create one.'
            }
          />
        </Card>
      )}

      {groupBy === "difficulty" && (
        <div className="space-y-4">
          {difficultyGroups.length === 0 ? (
            <Card className="border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No problems match the current search or category filters.
            </Card>
          ) : (
            difficultyGroups.map((group) => (
              <Card
                key={group.level}
                className="overflow-hidden border-border bg-card p-0 gap-0"
              >
                <CardHeader className="border-b border-border bg-muted/30 px-4 py-3 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2.5">
                    <Badge
                      variant="outline"
                      className={getDifficultyColor(group.level)}
                    >
                      {group.level}
                    </Badge>
                    <CardTitle className="text-sm font-semibold">
                      {group.level.charAt(0) +
                        group.level.slice(1).toLowerCase()}{" "}
                      Challenges
                    </CardTitle>
                  </div>
                  <CardDescription className="font-mono text-xs">
                    {group.items.length} problem
                    {group.items.length === 1 ? "" : "s"}
                  </CardDescription>
                </CardHeader>
                <ProblemTable
                  problems={group.items}
                  selectedTag={selectedTag}
                  onSelectTag={setSelectedTag}
                  onEdit={handleEdit}
                  emptyMessage="No problems in this category."
                />
              </Card>
            ))
          )}
        </div>
      )}

      {groupBy === "topic" && (
        <div className="space-y-4">
          {topicGroups.length === 0 ? (
            <Card className="border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No problems match the current search or category filters.
            </Card>
          ) : (
            topicGroups.map(([topic, items]) => (
              <Card
                key={topic}
                className="overflow-hidden border-border bg-card p-0 gap-0"
              >
                <CardHeader className="border-b border-border bg-muted/30 px-4 py-3 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2">
                    <Tag className="size-3.5 text-primary" />
                    <CardTitle className="text-sm font-semibold uppercase tracking-wide">
                      {topic}
                    </CardTitle>
                  </div>
                  <CardDescription className="font-mono text-xs">
                    {items.length} problem{items.length === 1 ? "" : "s"}
                  </CardDescription>
                </CardHeader>
                <ProblemTable
                  problems={items}
                  selectedTag={selectedTag}
                  onSelectTag={setSelectedTag}
                  onEdit={handleEdit}
                  emptyMessage="No problems in this topic."
                />
              </Card>
            ))
          )}
        </div>
      )}

      {totalPages > 1 && (
        <Pagination className="mt-4">
          <PaginationContent>
            {page !== 1 && (
              <PaginationItem className="cursor-pointer">
                <PaginationLink onClick={() => goToPage(page - 1)}>
                  {page - 1}
                </PaginationLink>
              </PaginationItem>
            )}
            <PaginationItem className="cursor-pointer">
              <PaginationLink isActive onClick={() => goToPage(page)}>
                {page}
              </PaginationLink>
            </PaginationItem>
            {page < totalPages && (
              <PaginationItem className="cursor-pointer">
                <PaginationLink onClick={() => goToPage(page + 1)}>
                  {page + 1}
                </PaginationLink>
              </PaginationItem>
            )}
          </PaginationContent>
        </Pagination>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingProblem ? "Edit Problem" : "Create New Problem"}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto">
            <div className="p-4">
              <CreateProblem
                onSubmit={onSubmitForm}
                initialFormState={
                  editingProblem
                    ? {
                        problemSlug: editingProblem.problemSlug,
                        problemName: editingProblem.problemName,
                        problemDesc: editingProblem.problemDesc,
                        problemTags: editingProblem.problemTags,
                        problemLevel: editingProblem.problemLevel,
                      }
                    : undefined
                }
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
