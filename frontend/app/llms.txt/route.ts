import { getPublicProblemsCatalog } from "@/lib/geo";
import { getSiteUrl, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";

export const revalidate = 300;

export async function GET() {
  const siteUrl = getSiteUrl();
  const problems = await getPublicProblemsCatalog(100);

  const lines: string[] = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `MLCode gives learners isolated Kubernetes JupyterLab pods preloaded with datasets and evaluates model submissions automatically through an event-driven grading pipeline.`,
    "",
    "## Primary Pages",
    `- [Home](${siteUrl}/): Platform overview and quick entry into interactive ML challenges.`,
    `- [ML Problemset](${siteUrl}/problemset): Searchable catalog of Easy, Medium, and Hard machine learning problems.`,
    `- [Features & Architecture](${siteUrl}/features): Details on live Jupyter pods, auto-grading, microservice architecture, and FAQ.`,
    `- [Full Knowledge Digest](${siteUrl}/llms-full.txt): Complete Markdown reference including problem statements and FAQ answers.`,
    "",
  ];

  if (problems.length > 0) {
    lines.push("## Machine Learning Challenges");
    for (const p of problems) {
      const level = p.problemLevel ? ` [${p.problemLevel}]` : "";
      const tags = p.problemTags ? ` (${p.problemTags})` : "";
      lines.push(
        `- [${p.problemName}](${siteUrl}/problems/${encodeURIComponent(p.problemSlug)})${level}${tags}`,
      );
    }
    lines.push("");
  }

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
