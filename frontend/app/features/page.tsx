import type { Metadata } from "next";
import FeaturesSection from "@/components/ui/FeatureSection";
import { buildBreadcrumbJsonLd, buildFaqJsonLd } from "@/lib/geo";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Features & Architecture",
  description:
    "Explore MLCode's isolated Kubernetes Jupyter pods, real datasets, Kafka auto-grading pipeline, and scalable microservice architecture.",
  path: "/features",
  keywords: [
    "kubernetes jupyter pods",
    "automated ml grading",
    "microservice architecture",
    "machine learning sandbox",
  ],
});

export default function Features() {
  const faqJsonLd = buildFaqJsonLd();
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Features & Architecture", path: "/features" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <FeaturesSection isStandalonePage />
    </>
  );
}
