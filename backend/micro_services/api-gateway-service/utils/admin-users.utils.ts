import type { NotebookPodSummary } from '../../container-service/services/container.service';
import type { AdminClerkUserDetails } from '../services/user.service';
import config from '../../configs/dotenv.config';

export interface UserSubmissionStatsRow {
  userId: string;
  totalSubmissions: number;
  acceptedSubmissions: number;
  attemptedSubmissions: number;
  failedSubmissions: number;
  pendingSubmissions: number;
  attemptedProblems: number;
  solvedProblems: number;
  lastSubmissionAt: string | Date | null;
}

export interface AdminUserActiveSession {
  sessionId?: string;
  problem?: string;
  currentStatus?: string;
  ready: boolean;
  cpuMillicores: number | null;
  memoryMiB: number | null;
  uptimeSeconds: number | null;
}

export interface AdminUserRecord {
  userId: string;
  username: string | null;
  name: string | null;
  email: string | null;
  imageUrl: string | null;
  role: string | null;
  isMLCodeUser: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
  totalSubmissions: number;
  acceptedSubmissions: number;
  attemptedProblems: number;
  solvedProblems: number;
  acceptanceRate: number;
  lastSubmissionAt: string | null;
  activePodsCount: number;
  activeSessions: AdminUserActiveSession[];
}

export function buildAdminUsersSummaryAndList(
  dbUsers: Array<{ userId: string }>,
  submissionStats: UserSubmissionStatsRow[],
  notebookPods: NotebookPodSummary[],
  clerkUsersMap: Record<string, AdminClerkUserDetails>,
) {
  const statsByUser = new Map<string, UserSubmissionStatsRow>();
  for (const row of submissionStats) {
    statsByUser.set(row.userId, row);
  }

  const podsByUser = new Map<string, AdminUserActiveSession[]>();
  for (const pod of notebookPods) {
    if (!pod.userId) continue;
    const list = podsByUser.get(pod.userId) ?? [];
    list.push({
      sessionId: pod.sessionId,
      problem: pod.problem,
      currentStatus: pod.currentStatus,
      ready: pod.ready,
      cpuMillicores: pod.cpuMillicores,
      memoryMiB: pod.memoryMiB,
      uptimeSeconds: pod.uptimeSeconds,
    });
    podsByUser.set(pod.userId, list);
  }

  const allUserIds = Array.from(
    new Set([
      ...dbUsers.map((u) => u.userId),
      ...submissionStats.map((s) => s.userId),
      ...Array.from(podsByUser.keys()),
    ]),
  );

  const users: AdminUserRecord[] = allUserIds.map((userId) => {
    const clerk = clerkUsersMap[userId];
    const stats = statsByUser.get(userId);
    const activeSessions = podsByUser.get(userId) ?? [];
    const totalSubmissions = stats?.totalSubmissions ?? 0;
    const acceptedSubmissions = stats?.acceptedSubmissions ?? 0;

    return {
      userId,
      username: clerk?.username ?? null,
      name: clerk?.name ?? null,
      email: clerk?.email ?? null,
      imageUrl: clerk?.imageUrl ?? null,
      role: clerk?.role ?? null,
      isMLCodeUser: clerk?.isMLCodeUser ?? true,
      createdAt: clerk?.createdAt ?? null,
      lastSignInAt: clerk?.lastSignInAt ?? null,
      totalSubmissions,
      acceptedSubmissions,
      attemptedProblems: stats?.attemptedProblems ?? 0,
      solvedProblems: stats?.solvedProblems ?? 0,
      acceptanceRate:
        totalSubmissions > 0
          ? Math.round((acceptedSubmissions / totalSubmissions) * 1000) / 10
          : 0,
      lastSubmissionAt: stats?.lastSubmissionAt
        ? new Date(stats.lastSubmissionAt).toISOString()
        : null,
      activePodsCount: activeSessions.length,
      activeSessions,
    };
  });

  users.sort((a, b) => {
    if (b.activePodsCount !== a.activePodsCount) {
      return b.activePodsCount - a.activePodsCount;
    }
    if (b.totalSubmissions !== a.totalSubmissions) {
      return b.totalSubmissions - a.totalSubmissions;
    }
    return (b.createdAt ?? 0) - (a.createdAt ?? 0);
  });

  const summary = {
    totalUsers: users.length,
    activeSessionUsers: users.filter((u) => u.activePodsCount > 0).length,
    submittingUsers: users.filter((u) => u.totalSubmissions > 0).length,
    proUsers: users.filter((u) => {
      const normalized = (u.role ?? '').toLowerCase();
      return (
        u.role === config.CLERK_PRO_MEMBER_ROLE ||
        normalized === 'pro_member' ||
        normalized === 'pro member'
      );
    }).length,
    adminUsers: users.filter(
      (u) => typeof u.role === 'string' && u.role.toLowerCase().includes('admin'),
    ).length,
    totalActivePods: notebookPods.length,
  };

  return { summary, users };
}
