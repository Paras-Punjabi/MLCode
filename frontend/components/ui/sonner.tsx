"use client";

import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * Custom-styled Sonner toaster aligned with MLCode's design tokens across light and dark modes.
 */
const Toaster = ({ toastOptions, icons, position = "top-center", ...props }: ToasterProps) => {
  return (
    <Sonner
      className="mlcode-toaster group"
      position={position}
      gap={10}
      icons={{
        success: (
          <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/25 dark:text-emerald-400">
            <CheckCircle2 className="size-4.5" />
          </span>
        ),
        info: (
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/25">
            <Info className="size-4.5" />
          </span>
        ),
        warning: (
          <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 ring-1 ring-amber-500/25 dark:text-amber-400">
            <AlertTriangle className="size-4.5" />
          </span>
        ),
        error: (
          <span className="flex size-8 items-center justify-center rounded-lg bg-red-500/15 text-red-600 ring-1 ring-red-500/25 dark:text-red-400">
            <AlertOctagon className="size-4.5" />
          </span>
        ),
        loading: (
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/25">
            <Loader2 className="size-4.5 animate-spin" />
          </span>
        ),
        close: <X className="size-3.5" />,
        ...icons,
      }}
      toastOptions={{
        ...toastOptions,
        classNames: {
          toast: "mlcode-toast",
          title: "mlcode-toast-title",
          description: "mlcode-toast-description",
          icon: "mlcode-toast-icon",
          closeButton: "mlcode-toast-close",
          actionButton: "mlcode-toast-action",
          cancelButton: "mlcode-toast-cancel",
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
