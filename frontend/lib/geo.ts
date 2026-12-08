import { cache } from "react";
import {
  getBackendUrl,
  getSiteUrl,
  SITE_DESCRIPTION,
  SITE_NAME,
  stripMarkdown,
} from "./seo";

export interface GeoProblemSummary {
  problemNumber?: number;
  problemName: string;
  problemSlug: string;
  problemDesc: string;
  problemTags?: string;
  problemLevel?: string;
}

export const ML_FAQ_ITEMS = [
  {
    question: "What is MLCode?",
    answer:
      "MLCode is an interactive machine learning practice platform where learners solve real-world regression, classification, clustering, and NLP challenges inside live Kubernetes-hosted JupyterLab notebooks with automated grading.",
  },
  {
    question: "How does automated grading work on MLCode?",
    answer:
      "When you submit a solution from a problem notebook, the submission is queued through Kafka and evaluated by a grading worker pipeline against held-out test datasets and JSON schemas in object storage, checking test case predictions within numeric tolerance.",
  },
  {
    question: "Do I need to install Python or Jupyter locally?",
    answer:
      "No local setup is required. Clicking Start Session provisions an isolated Jupyter notebook pod preloaded with Python, pandas, scikit-learn, and the problem's datasets.",
  },
  {
    question: "What difficulty levels and ML topics are supported?",
    answer:
      "Challenges span Easy, Medium, and Hard tiers across supervised learning (linear/logistic regression, classification), unsupervised clustering, anomaly detection, and text classification.",
  },
] as const;

export const getPublicProblemBySlug = cache(
  async (problemSlug: string): Promise<GeoProblemSummary | null> => {
    const backendUrl = getBackendUrl();
    if (!backendUrl) return null;

    try {
      const res = await fetch(
        `${backendUrl}/services/problems/${encodeURIComponent(problemSlug)}`,
        {
          signal: AbortSignal.timeout(3000),
          next: { revalidate: 300 },
        },
      );
      if (!res.ok) return null;
      const body = (await res.json()) as {
        success?: boolean;
        data?: GeoProblemSummary;
      };
      return body?.success && body?.data?.problemName ? body.data : null;
    } catch {
      return null;
    }
  },
);

export const getPublicProblemsCatalog = cache(
  async (limit = 100): Promise<GeoProblemSummary[]> => {
    const backendUrl = getBackendUrl();
    if (!backendUrl) return [];

    try {
      const res = await fetch(
        `${backendUrl}/services/problems?page=1&limit=${limit}`,
        {
          signal: AbortSignal.timeout(3000),
          next: { revalidate: 300 },
        },
      );
      if (!res.ok) return [];
      const body = (await res.json()) as {
        success?: boolean;
        data?: GeoProblemSummary[];
      };
      return Array.isArray(body?.data) ? body.data : [];
    } catch {
      return [];
    }
  },
);

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
) {
  const siteUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${siteUrl}${item.path.startsWith("/") ? item.path : `/${item.path}`}`,
    })),
  };
}

export function buildFaqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: ML_FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildOrganizationAndSiteJsonLd() {
  const siteUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: SITE_NAME,
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          url: `${siteUrl}/mlcode.png`,
        },
        description: SITE_DESCRIPTION,
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        publisher: {
          "@id": `${siteUrl}/#organization`,
        },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${siteUrl}/problemset?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "WebApplication",
        name: SITE_NAME,
        url: siteUrl,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any",
        description: SITE_DESCRIPTION,
        featureList: [
          "Isolated Kubernetes JupyterLab notebook pods per challenge",
          "Real-world tabular, NLP, clustering, and anomaly detection datasets",
          "Automated Kafka & schema-validated submission grading",
          "Public user skill breakdown and submission history",
        ],
        publisher: {
          "@id": `${siteUrl}/#organization`,
        },
      },
    ],
  };
}

export function buildProblemJsonLd(problem: GeoProblemSummary) {
  const siteUrl = getSiteUrl();
  const tags = (problem.problemTags ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const problemUrl = `${siteUrl}/problems/${encodeURIComponent(problem.problemSlug)}`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LearningResource",
        name: problem.problemName,
        url: problemUrl,
        description: stripMarkdown(problem.problemDesc, 260),
        educationalLevel: problem.problemLevel || "MEDIUM",
        learningResourceType: "Machine Learning Practice Problem",
        inLanguage: "en",
        keywords: tags.join(", "),
        isAccessibleForFree: true,
        provider: {
          "@type": "Organization",
          name: SITE_NAME,
          url: siteUrl,
        },
        isPartOf: {
          "@type": "CollectionPage",
          name: `${SITE_NAME} Problemset`,
          url: `${siteUrl}/problemset`,
        },
      },
      buildBreadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Problemset", path: "/problemset" },
        {
          name: problem.problemName,
          path: `/problems/${encodeURIComponent(problem.problemSlug)}`,
        },
      ]),
    ],
  };
}
