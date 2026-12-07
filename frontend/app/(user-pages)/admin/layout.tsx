"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Cpu, ListChecks, Server, ShieldCheck, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const adminNavLinks = [
  {
    label: "Notebook Pod Analytics",
    tab: "analytics",
    href: "/admin?tab=analytics",
    icon: Cpu,
  },
  {
    label: "Cluster Analytics",
    tab: "cluster",
    href: "/admin?tab=cluster",
    icon: Server,
  },
  {
    label: "Problems",
    tab: "problemset",
    href: "/admin?tab=problemset",
    icon: ListChecks,
  },
  {
    label: "Users",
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
    <nav className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1 w-full sm:w-auto">
      {adminNavLinks.map(({ label, tab, href, icon: Icon }) => {
        const isActive = activeTab === tab;

        return (
          <Link
            key={tab}
            href={href}
            className={cn(
              "flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col grow w-full page-gutter-x space-y-6 py-6">
      <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Admin Console</h1>
            <p className="text-sm text-muted-foreground">
              Monitor live analytics, notebook telemetry, problems, and users.
            </p>
          </div>
        </div>

        <Suspense fallback={<div className="h-9 w-44 rounded-lg bg-card" />}>
          <AdminNavTabs />
        </Suspense>
      </div>

      <div className="flex-1 flex flex-col">{children}</div>
    </div>
  );
}
