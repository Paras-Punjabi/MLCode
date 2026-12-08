import type { Metadata } from "next";
import HeroSection from "@/components/HeroSection";
import { buildOrganizationAndSiteJsonLd } from "@/lib/geo";
import {
  buildPageMetadata,
  SITE_DEFAULT_TITLE,
  SITE_DESCRIPTION,
} from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: SITE_DEFAULT_TITLE,
  description: SITE_DESCRIPTION,
  path: "/",
});

export default function Home() {
  const jsonLd = buildOrganizationAndSiteJsonLd();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HeroSection />
    </>
  );
}
