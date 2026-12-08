import type { MetadataRoute } from "next";
import { getBackendUrl, getSiteUrl } from "@/lib/seo";

export const revalidate = 300;

interface SitemapProblemItem {
  problemSlug?: string;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const backendUrl = getBackendUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/problemset`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/features`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];

  if (!backendUrl) {
    return staticRoutes;
  }

  try {
    const res = await fetch(
      `${backendUrl}/services/problems?page=1&limit=100`,
      {
        signal: AbortSignal.timeout(3000),
        next: { revalidate: 300 },
      },
    );
    if (!res.ok) return staticRoutes;
    const body = (await res.json()) as {
      success?: boolean;
      data?: SitemapProblemItem[];
    };
    const items = Array.isArray(body?.data) ? body.data : [];
    const problemRoutes: MetadataRoute.Sitemap = items
      .filter((item): item is { problemSlug: string } =>
        Boolean(item?.problemSlug && typeof item.problemSlug === "string"),
      )
      .map((item) => ({
        url: `${siteUrl}/problems/${encodeURIComponent(item.problemSlug)}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.85,
      }));

    return [...staticRoutes, ...problemRoutes];
  } catch {
    return staticRoutes;
  }
}
