import type { Metadata } from "next";
import { buildProblemJsonLd, getPublicProblemBySlug } from "@/lib/geo";
import { buildPageMetadata, slugToTitle, stripMarkdown } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ problemSlug: string }>;
}): Promise<Metadata> {
  const { problemSlug } = await params;
  const fallbackTitle = slugToTitle(problemSlug);
  const problem = await getPublicProblemBySlug(problemSlug);

  if (!problem) {
    return buildPageMetadata({
      title: fallbackTitle,
      description: `Solve the ${fallbackTitle} machine learning challenge interactively with live datasets and Jupyter notebooks on MLCode.`,
      path: `/problems/${encodeURIComponent(problemSlug)}`,
    });
  }

  const tags = (problem.problemTags ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const description = problem.problemDesc
    ? stripMarkdown(problem.problemDesc, 160)
    : `Solve ${problem.problemName} (${problem.problemLevel ?? "ML"}) in a live Jupyter environment on MLCode.`;

  return buildPageMetadata({
    title: problem.problemName,
    description,
    path: `/problems/${encodeURIComponent(problemSlug)}`,
    keywords: [problem.problemName, problem.problemLevel ?? "ML", ...tags],
    type: "article",
  });
}

export default async function ProblemDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ problemSlug: string }>;
}) {
  const { problemSlug } = await params;
  const problem = await getPublicProblemBySlug(problemSlug);
  const jsonLd = problem ? buildProblemJsonLd(problem) : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {children}
    </>
  );
}
