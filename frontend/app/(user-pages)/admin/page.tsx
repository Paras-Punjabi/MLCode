"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Loader from "@/components/Loader";
import AdminAnalytics from "@/components/admin/AdminAnalytics";
import AdminProblemSet from "@/components/admin/AdminProblemSet";
import AdminUsers from "@/components/admin/AdminUsers";

type AdminTab = "analytics" | "problemset" | "users";
const VALID_TABS: AdminTab[] = ["analytics", "problemset", "users"];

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
