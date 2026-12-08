import { getPublicProblemsCatalog, ML_FAQ_ITEMS } from "@/lib/geo";
import { getSiteUrl, SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";

export const revalidate = 300;

export async function GET() {
  const siteUrl = getSiteUrl();
  const problems = await getPublicProblemsCatalog(100);

  const sections: string[] = [
    `# ${SITE_NAME} — Full Documentation for AI Systems`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `Canonical URL: ${siteUrl}`,
    `Sitemap: ${siteUrl}/sitemap.xml`,
    "",
    "## Platform Overview",
    "- **Interactive Jupyter Pods**: Each challenge launches a dedicated Kubernetes JupyterLab container pod synced with problem datasets.",
    "- **Automated Grading Pipeline**: Submissions are queued via Kafka and validated row-by-row against held-out datasets and schema constraints.",
    "- **Microservice Architecture**: API Gateway, Problem Service (PostgreSQL + Redis LFU cache), Submission Service (Kafka + MinIO), and Container Service (Kubernetes).",
    "",
    "## Frequently Asked Questions",
  ];

  for (const faq of ML_FAQ_ITEMS) {
    sections.push(`### ${faq.question}`, faq.answer, "");
  }

  if (problems.length > 0) {
    sections.push("## Full Problem Catalog", "");
    for (const p of problems) {
      sections.push(
        `### ${p.problemNumber ? `#${p.problemNumber} ` : ""}${p.problemName}`,
        `- URL: ${siteUrl}/problems/${encodeURIComponent(p.problemSlug)}`,
        `- Difficulty: ${p.problemLevel || "UNSPECIFIED"}`,
        `- Topics: ${p.problemTags || "machine-learning"}`,
        "",
        p.problemDesc.trim(),
        "",
        "---",
        "",
      );
    }
  }

  return new Response(sections.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
