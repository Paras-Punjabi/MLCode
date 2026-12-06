"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth.context";

const emptySubscribe = () => () => {};

export default function AdminNavLink() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const { isAdmin } = useAuth();

  if (!isClient || !isAdmin) return null;

  return (
    <Link href="/admin?tab=analytics" className="nav-link">
      Admin
    </Link>
  );
}
