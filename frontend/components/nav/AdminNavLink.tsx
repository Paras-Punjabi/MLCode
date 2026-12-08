"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth.context";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

export default function AdminNavLink({
  className,
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const { isAdmin } = useAuth();

  if (!isClient || !isAdmin) return null;

  return (
    <Link
      href="/admin?tab=analytics"
      onClick={onClick}
      className={cn("nav-link", className)}
    >
      Admin
    </Link>
  );
}
