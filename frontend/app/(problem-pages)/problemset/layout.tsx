import type { Metadata } from "next";
import { buildBreadcrumbJsonLd } from "@/lib/geo";
import { buildPageMetadata, getSiteUrl, SITE_NAME } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "ML Problemset",
  description:
    "Browse machine learning and data science challenges across Easy, Medium, and Hard difficulty tiers and solve them in live Jupyter notebooks.",
  path: "/problemset",
  keywords: [
    "ml problemset",
    "machine learning challenges",
    "data science problems",
    "classification regression problems",
  ],
});

export default function ProblemsetLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const siteUrl = getSiteUrl();
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: `${SITE_NAME} ML Problemset`,
        url: `${siteUrl}/problemset`,
        description:
          "Curated machine learning and data science challenges across Easy, Medium, and Hard difficulty levels.",
        isPartOf: {
          "@type": "WebSite",
          name: SITE_NAME,
          url: siteUrl,
        },
      },
      buildBreadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "ML Problemset", path: "/problemset" },
      ]),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      {children}
    </>
  );
}
