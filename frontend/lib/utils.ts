import axios from "axios";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getFullAPIURL(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!baseUrl) return path;
  const url = new URL(baseUrl);
  url.pathname = path;
  return url.toString();
}

export function isRequestCanceled(error: unknown): boolean {
  return axios.isCancel(error);
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Unable to connect to the server. Please try again.",
): string {
  if (axios.isAxiosError(error)) {
    const responseMessage = (error.response?.data as { message?: string } | undefined)
      ?.message;
    return responseMessage || error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export type MembershipTier = "admin" | "pro" | "member";

export interface MembershipTierInfo {
  tier: MembershipTier;
  label: string;
  maxNotebooks: number;
  badgeClass: string;
}

export function getMembershipTierInfo(
  role?: string | null,
): MembershipTierInfo {
  const normalized = (role ?? "").trim().toLowerCase();

  if (normalized.includes("admin")) {
    return {
      tier: "admin",
      label: "Admin",
      maxNotebooks: 5,
      badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    };
  }

  if (normalized.includes("pro")) {
    return {
      tier: "pro",
      label: "Pro Member",
      maxNotebooks: 5,
      badgeClass: "border-primary/40 bg-primary/15 text-primary",
    };
  }

  return {
    tier: "member",
    label: "Member",
    maxNotebooks: 1,
    badgeClass: "border-border bg-muted/60 text-muted-foreground",
  };
}
