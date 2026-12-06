"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { AlertCircle, ChevronRight, Code2, Search } from "lucide-react";
import useAxios from "@/hooks/useAxios";
import { type Problem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/utils";
import Loader from "@/components/Loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

const DIFFICULTIES = ["ALL", "EASY", "MEDIUM", "HARD"] as const;
type DifficultyFilter = (typeof DIFFICULTIES)[number];

const getDifficultyBadgeClass = (problemLevel: string) => {
  switch (problemLevel) {
    case "EASY":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/25";
    case "MEDIUM":
      return "bg-amber-500/10 text-amber-400 border-amber-500/25";
    case "HARD":
      return "bg-rose-500/10 text-rose-400 border-rose-500/25";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
};

const ProblemRow = ({ problem }: { problem: Problem }) => {
  const tags = (problem.problemTags ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return (
    <Link
      href={`/problems/${problem.problemSlug}?tab=question`}
      className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 md:px-5 py-4 hover:bg-muted/40 transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-mono text-sm text-muted-foreground w-9 shrink-0">
          #{problem.problemNumber}
        </span>
        <span className="font-medium text-base text-foreground group-hover:text-primary transition-colors truncate">
          {problem.problemName}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 sm:gap-4 shrink-0 pl-12 sm:pl-0">
        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {tags.map((tag) => (
              <Badge
                key={tag}
                variant="secondary"
                className="text-xs uppercase font-medium tracking-wide"
              >
                {tag}
              </Badge>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-semibold min-w-[74px] ${getDifficultyBadgeClass(problem.problemLevel)}`}
          >
            {problem.problemLevel}
          </span>
          <ChevronRight className="size-4 text-muted-foreground/60 group-hover:text-primary group-hover:translate-x-0.5 transition-all hidden sm:block" />
        </div>
      </div>
    </Link>
  );
};

function ProblemSetContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const page = parseInt(searchParams.get("page") as string) || 1;
  const [searchQuery, setSearchQuery] = useState("");
  const [difficultyFilter, setDifficultyFilter] =
    useState<DifficultyFilter>("ALL");

  const [{ data, loading, error }, refetch] = useAxios(
    {
      url: "/services/problems",
      params: { page },
    },
    { useCache: true, autoCancel: false },
  );

  const problems: Problem[] | undefined = Array.isArray(data?.data)
    ? data.data
    : undefined;

  useEffect(() => {
    if (!loading && problems && problems.length === 0 && page !== 1) {
      router.push("/problemset");
    }
  }, [loading, problems, page, router]);

  if (loading) {
    return <Loader />;
  }

  if (error || !data || data.success === false || !problems) {
    const errorMessage =
      data?.message ||
      getApiErrorMessage(
        error,
        "Unable to load problems. Please check if the server is running and try again.",
      );
    return (
      <div className="w-full page-gutter-x py-10">
        <Card className="max-w-lg mx-auto border-border bg-card p-8 text-center flex flex-col items-center gap-4">
          <div className="size-11 rounded-full bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-400">
            <AlertCircle className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="text-lg font-semibold text-foreground">
              Failed to load problems
            </p>
            <p className="text-sm text-muted-foreground">{errorMessage}</p>
          </div>
          <Button
            variant="secondary"
            className="cursor-pointer"
            onClick={() => {
              refetch().catch(() => {});
            }}
          >
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  const totalPages: number = data.pagination?.total_pages ?? 1;

  if (problems.length === 0 && page !== 1) {
    return <Loader />;
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProblems = problems.filter((problem) => {
    const matchesDifficulty =
      difficultyFilter === "ALL" || problem.problemLevel === difficultyFilter;
    if (!matchesDifficulty) return false;
    if (!normalizedQuery) return true;
    return (
      problem.problemName.toLowerCase().includes(normalizedQuery) ||
      String(problem.problemNumber).includes(normalizedQuery) ||
      (problem.problemTags ?? "").toLowerCase().includes(normalizedQuery)
    );
  });

  const hasActiveFilters =
    normalizedQuery.length > 0 || difficultyFilter !== "ALL";

  return (
    <div className="w-full page-gutter-x py-6 md:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center text-primary">
              <Code2 className="size-5" />
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              Problemset
            </h1>
            <Badge variant="secondary" className="ml-1 font-mono">
              {filteredProblems.length}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Solve machine learning challenges in interactive Jupyter notebook
            environments.
          </p>
        </div>
        {totalPages > 1 && (
          <span className="text-xs font-medium text-muted-foreground">
            Page {page} of {totalPages}
          </span>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, #number, or tag..."
            className="pl-9 bg-card border-border"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTIES.map((level) => {
            const active = difficultyFilter === level;
            return (
              <Button
                key={level}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => setDifficultyFilter(level)}
                className={`cursor-pointer text-xs font-semibold ${
                  active
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {level === "ALL" ? "All" : level}
              </Button>
            );
          })}
        </div>
      </div>

      <Card className="border-border bg-card overflow-hidden p-0 gap-0">
        <div className="hidden sm:flex items-center justify-between px-4 md:px-5 py-2.5 bg-muted/40 border-b border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <span>Problem</span>
          <span className="pr-6">Tags &amp; Difficulty</span>
        </div>
        {filteredProblems.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              {hasActiveFilters
                ? "No problems match your current filters."
                : "No problems found."}
            </p>
            {hasActiveFilters && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="cursor-pointer"
                onClick={() => {
                  setSearchQuery("");
                  setDifficultyFilter("ALL");
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredProblems.map((problem) => (
              <ProblemRow key={problem.problemSlug} problem={problem} />
            ))}
          </div>
        )}
      </Card>

      {totalPages > 1 && (
        <Pagination className="pt-2">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href={`/problemset?page=${Math.max(1, page - 1)}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (page > 1) {
                    router.push(`/problemset?page=${page - 1}`);
                  }
                }}
                aria-disabled={page <= 1}
                className={
                  page <= 1
                    ? "pointer-events-none opacity-40"
                    : "cursor-pointer"
                }
              />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href={`/problemset?page=${page}`} isActive>
                {page}
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext
                href={`/problemset?page=${Math.min(totalPages, page + 1)}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (page < totalPages) {
                    router.push(`/problemset?page=${page + 1}`);
                  }
                }}
                aria-disabled={page >= totalPages}
                className={
                  page >= totalPages
                    ? "pointer-events-none opacity-40"
                    : "cursor-pointer"
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}

export default function ProblemSet() {
  return (
    <Suspense fallback={<Loader />}>
      <ProblemSetContent />
    </Suspense>
  );
}
