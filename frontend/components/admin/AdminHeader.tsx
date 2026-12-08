"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Cpu, ListChecks, Server, ShieldCheck, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const adminNavLinks = [
  {
    label: "Notebook Pod Analytics",
    shortLabel: "Notebooks",
    tab: "analytics",
    href: "/admin?tab=analytics",
    icon: Cpu,
  },
  {
    label: "Cluster Analytics",
    shortLabel: "Cluster",
    tab: "cluster",
    href: "/admin?tab=cluster",
    icon: Server,
  },
  {
    label: "Problems",
    shortLabel: "Problems",
    tab: "problemset",
    href: "/admin?tab=problemset",
    icon: ListChecks,
  },
  {
    label: "Users",
    shortLabel: "Users",
    tab: "users",
    href: "/admin?tab=users",
    icon: Users,
  },
];

function AdminNavTabs() {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const activeTab =
    rawTab === "cluster" || rawTab === "problemset" || rawTab === "users"
      ? rawTab
      : "analytics";

  return (
    <nav
      aria-label="Admin console tabs"
      className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1 w-full lg:w-auto"
    >
      {adminNavLinks.map(({ label, shortLabel, tab, href, icon: Icon }) => {
        const isActive = activeTab === tab;

        return (
          <Link
            key={tab}
            href={href}
            className={cn(
              "flex items-center justify-center gap-1.5 sm:gap-2 rounded-md px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="sm:hidden">{shortLabel}</span>
            <span className="hidden sm:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export default function AdminHeader() {
  return (
    <div className="flex flex-col gap-4 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
          <ShieldCheck className="size-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Admin Console
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Monitor live analytics, notebook telemetry, problems, and users.
          </p>
        </div>
      </div>

      <Suspense fallback={<div className="h-9 w-full sm:w-64 rounded-lg bg-card" />}>
        <AdminNavTabs />
      </Suspense>
    </div>
  );
}
