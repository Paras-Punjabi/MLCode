import type { Metadata } from "next";

export const SITE_NAME = "MLCode";
export const SITE_DEFAULT_TITLE =
  "MLCode — Master Machine Learning Through Code";
export const SITE_DESCRIPTION =
  "Solve real-world machine learning challenges in live Kubernetes Jupyter notebook environments. Write models, train on real datasets, and get automated grading.";
export const SITE_KEYWORDS = [
  "machine learning practice",
  "data science challenges",
  "jupyter notebook online",
  "python ml coding platform",
  "kaggle alternative",
  "scikit-learn",
  "deep learning practice",
  "MLCode",
];

export const DEFAULT_OG_IMAGE = "/mlcode.png";

export function formatDocumentTitle(
  ...parts: Array<string | null | undefined>
): string {
  const clean = parts.map((p) => p?.trim()).filter(Boolean) as string[];
  return clean.length > 0 ? `${clean.join(" | ")} | ${SITE_NAME}` : SITE_NAME;
}

export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export function getBackendUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_BACKEND_URL?.trim();
  return raw ? raw.replace(/\/+$/, "") : null;
}

export function slugToTitle(slug: string): string {
  return decodeURIComponent(slug)
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function stripMarkdown(markdown: string, maxLength = 160): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 1).trimEnd()}…`;
}

export function buildPageMetadata({
  title,
  description = SITE_DESCRIPTION,
  path = "/",
  keywords = [],
  noIndex = false,
  type = "website",
  image = DEFAULT_OG_IMAGE,
}: {
  title: string;
  description?: string;
  path?: string;
  keywords?: string[];
  noIndex?: boolean;
  type?: "website" | "article" | "profile";
  image?: string;
}): Metadata {
  const isDefaultTitle = title === SITE_DEFAULT_TITLE;
  const fullTitle = isDefaultTitle ? title : `${title} | ${SITE_NAME}`;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  return {
    title: isDefaultTitle ? { absolute: title } : title,
    description,
    keywords: Array.from(new Set([...SITE_KEYWORDS, ...keywords])),
    alternates: noIndex ? undefined : { canonical: normalizedPath },
    robots: noIndex
      ? {
          index: false,
          follow: false,
          nocache: true,
          googleBot: { index: false, follow: false },
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-snippet": -1,
            "max-image-preview": "large",
            "max-video-preview": -1,
          },
        },
    openGraph: {
      title: fullTitle,
      description,
      url: normalizedPath,
      siteName: SITE_NAME,
      type,
      images: [
        {
          url: image,
          alt: `${SITE_NAME} preview`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [image],
    },
  };
}
