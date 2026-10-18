import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getFullAPIURL(path: string) {
  const url = new URL(process.env.NEXT_PUBLIC_BACKEND_URL!);
  url.pathname = path;
  return url;
}
