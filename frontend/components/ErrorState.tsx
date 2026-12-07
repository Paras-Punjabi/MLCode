"use client";

import Link from "next/link";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  title: string;
  message?: string;
  onRetry?: () => void;
  actionHref?: string;
  actionLabel?: string;
  compact?: boolean;
  className?: string;
}

export default function ErrorState({
  title,
  message = "Unable to connect to the server. Please try again.",
  onRetry,
  actionHref,
  actionLabel,
  compact = false,
  className,
}: ErrorStateProps) {
  return (
    <Card
      className={cn(
        "border-rose-500/25 bg-card shadow-sm",
        compact ? "w-full" : "w-full max-w-lg mx-auto",
        className,
      )}
    >
      <CardContent
        className={cn(
          "flex flex-col items-center justify-center gap-4 text-center",
          compact ? "px-6 py-8" : "p-8 sm:p-10",
        )}
      >
        <div className="flex size-12 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-400">
          <AlertCircle className="size-6" />
        </div>
        <div className="space-y-1.5">
          <p className="text-lg font-semibold text-foreground">{title}</p>
          <p className="max-w-md text-sm text-muted-foreground">{message}</p>
        </div>
        {(onRetry || (actionHref && actionLabel)) && (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {onRetry && (
              <Button
                type="button"
                variant="secondary"
                className="cursor-pointer gap-2"
                onClick={onRetry}
              >
                <RefreshCw className="size-4" />
                Retry
              </Button>
            )}
            {actionHref && actionLabel && (
              <Button
                asChild
                variant="outline"
                className="cursor-pointer border-border"
              >
                <Link href={actionHref}>{actionLabel}</Link>
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
