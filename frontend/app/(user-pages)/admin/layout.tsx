import type { Metadata } from "next";
import AdminHeader from "@/components/admin/AdminHeader";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Admin Console",
  description:
    "MLCode administrative console for cluster analytics, notebook telemetry, problem management, and users.",
  noIndex: true,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col grow w-full page-gutter-x space-y-6 py-6">
      <AdminHeader />
      <div className="flex-1 flex flex-col min-w-0">{children}</div>
    </div>
  );
}
