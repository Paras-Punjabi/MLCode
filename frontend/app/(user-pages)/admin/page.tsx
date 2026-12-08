"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Loader from "@/components/Loader";
import AdminAnalytics from "@/components/admin/AdminAnalytics";
import AdminCluster from "@/components/admin/AdminCluster";
import AdminProblemSet from "@/components/admin/AdminProblemSet";
import AdminUsers from "@/components/admin/AdminUsers";
import { formatDocumentTitle } from "@/lib/seo";

type AdminTab = "analytics" | "cluster" | "problemset" | "users";
const VALID_TABS: AdminTab[] = ["analytics", "cluster", "problemset", "users"];
const ADMIN_TAB_TITLES: Record<AdminTab, string> = {
  analytics: "Notebook Pod Analytics",
  cluster: "Cluster Analytics",
  problemset: "Problems",
  users: "Users",
};

function AdminTabContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawTab = searchParams.get("tab");
  const isValidTab = rawTab !== null && VALID_TABS.includes(rawTab as AdminTab);
  const activeTab: AdminTab = isValidTab ? (rawTab as AdminTab) : "analytics";

  useEffect(() => {
    if (!isValidTab) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", "analytics");
      router.replace(`/admin?${params.toString()}`, { scroll: false });
    }
  }, [isValidTab, router, searchParams]);

  useEffect(() => {
    document.title = formatDocumentTitle(
      "Admin Console",
      ADMIN_TAB_TITLES[activeTab],
    );
  }, [activeTab]);

  if (activeTab === "cluster") {
    return <AdminCluster />;
  }
  if (activeTab === "problemset") {
    return <AdminProblemSet />;
  }
  if (activeTab === "users") {
    return <AdminUsers />;
  }
  return <AdminAnalytics />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<Loader />}>
      <AdminTabContent />
    </Suspense>
  );
}
