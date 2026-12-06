"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Loader from "@/components/Loader";

function AdminProblemSetRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "problemset");
    router.replace(`/admin?${params.toString()}`);
  }, [router, searchParams]);

  return <Loader />;
}

export default function AdminProblemSetRedirectPage() {
  return (
    <Suspense fallback={<Loader />}>
      <AdminProblemSetRedirect />
    </Suspense>
  );
}
