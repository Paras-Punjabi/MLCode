import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Award,
  Calendar,
  Code2,
  Target,
  TrendingUp,
} from "lucide-react";
import axiosInstance from "@/configs/axios.config";
import { buildBreadcrumbJsonLd } from "@/lib/geo";
import { buildPageMetadata, getBackendUrl, getSiteUrl } from "@/lib/seo";
import { getApiErrorMessage, getMembershipTierInfo } from "@/lib/utils";
import DifficultyProgressChart from "@/components/DifficultyProgressChart";
import ErrorState from "@/components/ErrorState";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface DifficultyProgress {
  solved: number;
  total: number;
}

interface RecentSubmissionSummary {
  submissionId: string;
  problemSlug: string;
  problemNumber: number | null;
  problemName: string;
  problemLevel: "EASY" | "MEDIUM" | "HARD";
  status: string;
  createdAt: string;
}

interface PublicProfilePayload {
  imageUrl: string;
  hasImage: boolean;
  username: string;
  firstName: string | null;
  lastName: string | null;
  role?: string | null;
  createdAt?: number | null;
  stats?: {
    solvedProblemsCount: number;
    attemptedProblemsCount: number;
    totalProblemsCount: number;
    totalSubmissions: number;
    acceptedSubmissions: number;
    acceptanceRate: number;
  };
  difficultyStats?: {
    EASY: DifficultyProgress;
    MEDIUM: DifficultyProgress;
    HARD: DifficultyProgress;
  };
  recentSubmissions?: RecentSubmissionSummary[];
}

function getInitials(displayName: string, username: string) {
  const parts = displayName.trim().split(/\s+/);
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (displayName || username).slice(0, 2).toUpperCase();
}

function formatDate(value: number | string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatMemberSince(value: number | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export async function generateMetadata(
  props: PageProps<"/user/[username]">,
): Promise<Metadata> {
  const { username } = await props.params;
  const decodedUsername = decodeURIComponent(username);
  const backendUrl = getBackendUrl();
  const fallbackDesc = `View @${decodedUsername}'s machine learning problem-solving progress and submissions on MLCode.`;

  if (!backendUrl) {
    return buildPageMetadata({
      title: `@${decodedUsername}`,
      description: fallbackDesc,
      path: `/user/${encodeURIComponent(decodedUsername)}`,
      type: "profile",
    });
  }

  try {
    const res = await fetch(
      `${backendUrl}/user/${encodeURIComponent(decodedUsername)}`,
      {
        signal: AbortSignal.timeout(3000),
        next: { revalidate: 300 },
      },
    );
    if (!res.ok) {
      return buildPageMetadata({
        title: `@${decodedUsername}`,
        description: fallbackDesc,
        path: `/user/${encodeURIComponent(decodedUsername)}`,
        type: "profile",
      });
    }
    const body = (await res.json()) as {
      data?: PublicProfilePayload;
    };
    const profile = body?.data;
    if (!profile) {
      return buildPageMetadata({
        title: `@${decodedUsername}`,
        description: fallbackDesc,
        path: `/user/${encodeURIComponent(decodedUsername)}`,
        type: "profile",
      });
    }

    const displayName =
      [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() ||
      profile.username;
    const solved = profile.stats?.solvedProblemsCount ?? 0;
    const total = profile.stats?.totalProblemsCount ?? 0;
    const acceptance = profile.stats?.acceptanceRate ?? 0;

    return buildPageMetadata({
      title: `${displayName} (@${profile.username})`,
      description: `${displayName} has solved ${solved}/${total} ML problems (${acceptance}% acceptance rate) on MLCode.`,
      path: `/user/${encodeURIComponent(profile.username)}`,
      type: "profile",
      keywords: [displayName, profile.username],
      image: profile.hasImage && profile.imageUrl ? profile.imageUrl : undefined,
    });
  } catch {
    return buildPageMetadata({
      title: `@${decodedUsername}`,
      description: fallbackDesc,
      path: `/user/${encodeURIComponent(decodedUsername)}`,
      type: "profile",
    });
  }
}

function getDifficultyBadgeClass(level: string) {
  switch (level) {
    case "EASY":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/25";
    case "MEDIUM":
      return "bg-amber-500/10 text-amber-400 border-amber-500/25";
    case "HARD":
      return "bg-rose-500/10 text-rose-400 border-rose-500/25";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function getStatusBadgeClass(status: string) {
  switch (status) {
    case "ACCEPTED":
      return "bg-emerald-500/10 text-emerald-400 border-emerald-500/25";
    case "ATTEMPTED":
      return "bg-amber-500/10 text-amber-400 border-amber-500/25";
    case "FAILED":
      return "bg-rose-500/10 text-rose-400 border-rose-500/25";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

const UserPublicProfile = async (props: PageProps<"/user/[username]">) => {
  const { username } = await props.params;
  let profile: PublicProfilePayload | null = null;
  let errorMessage: string | null = null;

  try {
    const response = await axiosInstance.get<{
      success: boolean;
      data: PublicProfilePayload;
      message: string;
    }>(`/user/${encodeURIComponent(username)}`);

    if (response.status === 404 || response?.data?.success === false) {
      notFound();
    }

    profile = response?.data?.data ?? null;
  } catch (err) {
    errorMessage = getApiErrorMessage(
      err,
      "Unable to load user profile. Server may be unavailable.",
    );
  }

  if (errorMessage) {
    return (
      <div className="max-w-7xl w-full mx-auto page-gutter-x py-12">
        <ErrorState
          title="Failed to load user profile"
          message={errorMessage}
          actionHref="/problemset"
          actionLabel="Browse Problems"
        />
      </div>
    );
  }

  if (!profile) {
    notFound();
  }

  const displayName =
    [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() ||
    profile.username;
  const tierInfo = getMembershipTierInfo(profile.role);
  const memberSince = formatMemberSince(profile.createdAt);
  const stats = profile.stats ?? {
    solvedProblemsCount: 0,
    attemptedProblemsCount: 0,
    totalProblemsCount: 0,
    totalSubmissions: 0,
    acceptedSubmissions: 0,
    acceptanceRate: 0,
  };
  const difficultyStats = profile.difficultyStats ?? {
    EASY: { solved: 0, total: 0 },
    MEDIUM: { solved: 0, total: 0 },
    HARD: { solved: 0, total: 0 },
  };
  const recentSubmissions = profile.recentSubmissions ?? [];

  const overallPercent =
    stats.totalProblemsCount > 0
      ? Math.round((stats.solvedProblemsCount / stats.totalProblemsCount) * 100)
      : 0;

  const siteUrl = getSiteUrl();
  const profilePath = `/user/${encodeURIComponent(profile.username)}`;
  const profileJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProfilePage",
        url: `${siteUrl}${profilePath}`,
        mainEntity: {
          "@type": "Person",
          name: displayName,
          alternateName: `@${profile.username}`,
          url: `${siteUrl}${profilePath}`,
          ...(profile.hasImage && profile.imageUrl
            ? { image: profile.imageUrl }
            : {}),
          interactionStatistic: [
            {
              "@type": "InteractionCounter",
              interactionType: "https://schema.org/AchieveAction",
              userInteractionCount: stats.solvedProblemsCount,
            },
          ],
        },
      },
      buildBreadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: `@${profile.username}`, path: profilePath },
      ]),
    ],
  };

  return (
    <div className="max-w-7xl w-full mx-auto page-gutter-x py-6 md:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(profileJsonLd) }}
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Identity Sidebar */}
        <Card className="lg:col-span-4 border-border bg-card overflow-hidden p-0 gap-0">
          <div className="h-24 bg-gradient-to-br from-primary/25 via-accent/15 to-transparent border-b border-border" />
          <div className="px-6 pb-6 -mt-12 space-y-5">
            <Avatar className="size-24 border-4 border-card shadow-lg">
              <AvatarImage
                src={profile.hasImage ? profile.imageUrl : undefined}
                alt={displayName}
              />
              <AvatarFallback className="text-2xl font-bold bg-primary/15 text-primary">
                {getInitials(displayName, profile.username)}
              </AvatarFallback>
            </Avatar>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-foreground break-words">
                  {displayName}
                </h1>
                <Badge
                  variant="outline"
                  className={`text-xs font-semibold ${tierInfo.badgeClass}`}
                >
                  {tierInfo.label}
                </Badge>
              </div>
              <p className="text-sm font-mono text-muted-foreground">
                @{profile.username}
              </p>
              {memberSince && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-2">
                  <Calendar className="size-3.5 text-primary" />
                  <span>Joined {memberSince}</span>
                </div>
              )}
            </div>

            <div className="h-px bg-border" />

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Membership Plan</span>
                <Badge
                  variant="outline"
                  className={`text-xs font-semibold ${tierInfo.badgeClass}`}
                >
                  {tierInfo.label}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Completion</span>
                <span className="font-semibold tabular-nums">
                  {overallPercent}% ({stats.solvedProblemsCount}/
                  {stats.totalProblemsCount})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Total Submissions</span>
                <span className="font-semibold tabular-nums">
                  {stats.totalSubmissions}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Acceptance Rate</span>
                <span className="font-semibold tabular-nums text-emerald-400">
                  {stats.acceptanceRate}%
                </span>
              </div>
            </div>

            <Button
              asChild
              variant="outline"
              className="w-full cursor-pointer border-border"
            >
              <Link href="/problemset">
                <Code2 className="size-4 mr-2" />
                Explore Problemset
              </Link>
            </Button>
          </div>
        </Card>

        {/* Right Activity & Stats Content */}
        <div className="lg:col-span-8 space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border-border bg-card">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardDescription>Problems Solved</CardDescription>
                <Award className="size-4 text-emerald-400" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  {stats.solvedProblemsCount}
                  <span className="text-sm font-normal text-muted-foreground ml-1">
                    / {stats.totalProblemsCount}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {overallPercent}% of problemset solved
                </p>
              </CardContent>
            </Card>

            <Card className="border-border bg-card">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardDescription>Attempted</CardDescription>
                <Target className="size-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  {stats.attemptedProblemsCount}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Unique challenges tried
                </p>
              </CardContent>
            </Card>

            <Card className="border-border bg-card">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardDescription>Acceptance Rate</CardDescription>
                <TrendingUp className="size-4 text-sky-400" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  {stats.acceptanceRate}%
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {stats.acceptedSubmissions} accepted of{" "}
                  {stats.totalSubmissions}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Difficulty Progress Card */}
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-lg">Progress by Difficulty</CardTitle>
              <CardDescription>
                Solved challenges broken down by problem difficulty level.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DifficultyProgressChart
                difficultyStats={difficultyStats}
                solvedProblemsCount={stats.solvedProblemsCount}
                totalProblemsCount={stats.totalProblemsCount}
              />
            </CardContent>
          </Card>

          {/* Recent Submissions */}
          <Card className="border-border bg-card overflow-hidden">
            <CardHeader className="border-b border-border flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">Recent Activity</CardTitle>
                <CardDescription>
                  Latest problem submissions by @{profile.username}.
                </CardDescription>
              </div>
              <Badge variant="secondary" className="font-mono">
                {recentSubmissions.length}
              </Badge>
            </CardHeader>
            {recentSubmissions.length === 0 ? (
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No recent submission activity.
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="px-4">Problem</TableHead>
                      <TableHead className="px-4">Difficulty</TableHead>
                      <TableHead className="px-4">Status</TableHead>
                      <TableHead className="px-4 text-right">Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentSubmissions.map((sub) => (
                      <TableRow
                        key={sub.submissionId}
                        className="border-border hover:bg-muted/30"
                      >
                        <TableCell className="px-4 py-3 font-medium text-sm">
                          <Link
                            href={`/problems/${encodeURIComponent(sub.problemSlug)}?tab=question`}
                            className="hover:text-primary hover:underline"
                          >
                            {sub.problemNumber !== null
                              ? `#${sub.problemNumber} `
                              : ""}
                            {sub.problemName}
                          </Link>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getDifficultyBadgeClass(sub.problemLevel)}`}
                          >
                            {sub.problemLevel}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(sub.status)}`}
                          >
                            {sub.status}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs text-muted-foreground text-right whitespace-nowrap font-mono">
                          {formatDate(sub.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

export default UserPublicProfile;
