import { Request, Response } from 'express';
import ProblemService from '../../problem-service/services/problem.service';
import UserService from '../services/user.service';
import ContainerService from '../../container-service/services/container.service';
import SubmissionService from '../../submission-service/services/submission.service';
import { createLogger, serializeError } from '../../../packages/logger';
import {
  uploadProblemFiles,
  validateProblemPayload,
} from '../utils/problem.utils';
import { buildAdminUsersSummaryAndList } from '../utils/admin-users.utils';

const logger = createLogger('admin-controller');
const problemService = new ProblemService();
const userService = new UserService();
const containerService = new ContainerService();
const submissionService = new SubmissionService();

export async function createProblem(req: Request, res: Response) {
  try {
    const payload = validateProblemPayload(req.body ?? {});
    if (!payload) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Invalid problem fields provided',
      });
    }

    const { problemSlug, problemName, problemDesc, problemTags, problemLevel } =
      payload;

    const data = await problemService.insertProblem(
      problemSlug,
      problemName,
      problemDesc,
      problemTags,
      problemLevel
    );

    const files = (req.files as Express.Multer.File[]) ?? [];
    const uploadedCount = await uploadProblemFiles(problemSlug, files);

    logger.info('Problem created and assets uploaded', {
      problemSlug,
      problemLevel,
      fileCount: uploadedCount,
    });

    res.status(201).json({
      success: true,
      data,
      message:
        'Problem inserted, Dataset and Answer Files Uploaded successfully',
    });
  } catch (err) {
    logger.error('Failed to create problem', {
      problemSlug: req.body?.problemSlug,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while inserting problem',
    });
  }
}

export async function updateProblem(req: Request, res: Response) {
  try {
    const payload = validateProblemPayload(req.body ?? {});
    if (!payload) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Invalid problem fields provided',
      });
    }

    const { problemSlug, problemName, problemDesc, problemTags, problemLevel } =
      payload;

    const data = await problemService.updateProblem(
      problemSlug,
      problemName,
      problemDesc,
      problemTags,
      problemLevel
    );

    if (!data || data.length === 0) {
      return res.status(404).json({
        success: false,
        data: null,
        message: `Problem ${problemSlug} not found`,
      });
    }

    const files = (req.files as Express.Multer.File[]) ?? [];
    const uploadedCount = await uploadProblemFiles(problemSlug, files);

    logger.info('Problem updated', {
      problemSlug,
      problemLevel,
      fileCount: uploadedCount,
    });

    res.status(200).json({
      success: true,
      data,
      message: 'Problem Updated Successfully',
    });
  } catch (err) {
    logger.error('Failed to update problem', {
      problemSlug: req.body?.problemSlug,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while updating problem',
    });
  }
}

export async function getAnalytics(req: Request, res: Response) {
  try {
    const [problemsCount, usersCount, rawPods, submissionAnalytics] =
      await Promise.all([
        problemService.getProblemsCountByLevel(),
        userService.getTotalUsers(),
        containerService.getAllNotebookPods(),
        submissionService.getSubmissionAnalytics(),
      ]);

    const [clusterNodes, userDetails] = await Promise.all([
      containerService.getClusterNodesMetrics(rawPods),
      userService.getUsersById(
        rawPods.map((item) => item.userId).filter(Boolean) as string[],
      ),
    ]);

    const notebooksData = rawPods.map((item) => {
      const user = item.userId ? userDetails[item.userId] : undefined;
      return {
        ...item,
        username: user?.username ?? null,
        email: user?.email,
        name: user?.name ?? null,
      };
    });

    const totalPods = notebooksData.length;
    const unhealthyReasons = new Set([
      'CrashLoopBackOff',
      'ImagePullBackOff',
      'ErrImagePull',
      'OOMKilled',
      'Error',
    ]);
    const isUnhealthy = (p: (typeof notebooksData)[number]) =>
      p.currentStatus === 'Failed' ||
      (p.stateReason !== null && unhealthyReasons.has(p.stateReason));

    const runningPods = notebooksData.filter(
      (p) => p.currentStatus === 'Running' && !isUnhealthy(p),
    ).length;
    const pendingPods = notebooksData.filter(
      (p) => p.currentStatus === 'Pending' && !isUnhealthy(p),
    ).length;
    const unhealthyPods = notebooksData.filter(isUnhealthy).length;
    const readyPods = notebooksData.filter((p) => p.ready).length;
    const totalRestarts = notebooksData.reduce(
      (sum, p) => sum + (p.restartCount ?? 0),
      0,
    );
    const totalCpuMillicores =
      Math.round(
        notebooksData.reduce((sum, p) => sum + (p.cpuMillicores ?? 0), 0) * 100,
      ) / 100;
    const totalMemoryMiB =
      Math.round(
        notebooksData.reduce((sum, p) => sum + (p.memoryMiB ?? 0), 0) * 10,
      ) / 10;
    const avgUptimeSeconds =
      totalPods > 0
        ? Math.round(
            notebooksData.reduce((sum, p) => sum + (p.uptimeSeconds ?? 0), 0) /
              totalPods,
          )
        : 0;

    const statusCountMap = new Map<string, number>();
    const problemCountMap = new Map<string, number>();
    const nodeCountMap = new Map<string, number>();
    const ageBucketsMap = new Map<string, number>([
      ['< 15m', 0],
      ['15-60m', 0],
      ['1-3h', 0],
      ['> 3h', 0],
    ]);

    for (const pod of notebooksData) {
      const statusLabel = isUnhealthy(pod)
        ? pod.stateReason || 'Failed'
        : pod.currentStatus || 'Unknown';
      statusCountMap.set(statusLabel, (statusCountMap.get(statusLabel) ?? 0) + 1);

      const prob = pod.problem || 'unknown';
      problemCountMap.set(prob, (problemCountMap.get(prob) ?? 0) + 1);

      const node = pod.nodeName || 'unassigned';
      nodeCountMap.set(node, (nodeCountMap.get(node) ?? 0) + 1);

      const mins = (pod.uptimeSeconds ?? 0) / 60;
      const bucket =
        mins < 15
          ? '< 15m'
          : mins < 60
            ? '15-60m'
            : mins < 180
              ? '1-3h'
              : '> 3h';
      ageBucketsMap.set(bucket, (ageBucketsMap.get(bucket) ?? 0) + 1);
    }

    const notebookSummary = {
      totalPods,
      runningPods,
      pendingPods,
      unhealthyPods,
      readyPods,
      totalRestarts,
      totalCpuMillicores,
      totalMemoryMiB,
      avgUptimeSeconds,
      statusBreakdown: Array.from(statusCountMap.entries()).map(
        ([status, count]) => ({ status, count }),
      ),
      ageBuckets: Array.from(ageBucketsMap.entries()).map(([bucket, count]) => ({
        bucket,
        count,
      })),
      byProblem: Array.from(problemCountMap.entries())
        .map(([problem, count]) => ({ problem, count }))
        .sort((a, b) => b.count - a.count),
      byNode: Array.from(nodeCountMap.entries()).map(([nodeName, count]) => ({
        nodeName,
        count,
      })),
    };

    const data = {
      usersCount,
      problemsCount,
      notebooksData,
      notebookSummary,
      clusterNodes,
      submissions: submissionAnalytics,
      generatedAt: new Date().toISOString(),
    };

    logger.info('Admin analytics fetched', {
      usersCount,
      activePods: notebooksData.length,
      totalSubmissions: submissionAnalytics.totalSubmissions,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      success: true,
      data,
      message: 'Platform & Notebook Analytics',
    });
  } catch (err) {
    logger.error('Failed to fetch admin analytics', {
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while getting analytics data',
    });
  }
}

export async function getNotebookPodAnalytics(req: Request, res: Response) {
  try {
    const { sessionId } = req.params;
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'sessionId is required',
      });
    }

    const podDetails = await containerService.getNotebookPodDetails(sessionId);
    if (!podDetails) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Notebook pod not found',
      });
    }

    const userDetails = podDetails.userId
      ? await userService.getUsersById([podDetails.userId])
      : {};
    const user = podDetails.userId ? userDetails[podDetails.userId] : undefined;

    res.status(200).json({
      success: true,
      data: {
        ...podDetails,
        username: user?.username ?? null,
        email: user?.email,
        name: user?.name ?? null,
      },
      message: 'Notebook Pod Metrics',
    });
  } catch (err) {
    logger.error('Failed to fetch notebook pod analytics', {
      sessionId: req.params?.sessionId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while getting pod metrics',
    });
  }
}

export async function terminateNotebookPod(req: Request, res: Response) {
  try {
    const { sessionId } = req.params;
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'sessionId is required',
      });
    }

    await containerService.stopNotebookPod(sessionId);
    logger.info('Admin terminated notebook pod', {
      adminUserId: req.userId,
      sessionId,
    });

    res.status(200).json({
      success: true,
      data: { sessionId },
      message: `Notebook session ${sessionId} terminated`,
    });
  } catch (err) {
    logger.error('Failed to terminate notebook pod', {
      adminUserId: req.userId,
      sessionId: req.params?.sessionId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while terminating notebook pod',
    });
  }
}

export async function getAdminUsers(req: Request, res: Response) {
  try {
    const [dbUsers, submissionStats, notebookPods] = await Promise.all([
      userService.findAll(),
      submissionService.getAllUserSubmissionStats(),
      containerService.getAllNotebookPods().catch((err) => {
        logger.warn('Failed to fetch notebook pods for admin users list', {
          error: serializeError(err),
        });
        return [];
      }),
    ]);

    const allIds = Array.from(
      new Set([
        ...dbUsers.map((u) => u.userId),
        ...submissionStats.map((s) => s.userId),
        ...notebookPods.map((p) => p.userId).filter((id): id is string => Boolean(id)),
      ]),
    );

    const clerkUsersMap = await userService.getDetailedUsersByIds(allIds);
    const payload = buildAdminUsersSummaryAndList(
      dbUsers,
      submissionStats,
      notebookPods,
      clerkUsersMap,
    );

    logger.info('Admin users list fetched', {
      totalUsers: payload.summary.totalUsers,
      activeSessionUsers: payload.summary.activeSessionUsers,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      success: true,
      data: payload,
      message: 'Registered users and activity overview',
    });
  } catch (err) {
    logger.error('Failed to fetch admin users list', {
      adminUserId: req.userId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while getting users data',
    });
  }
}

export async function getAdminUserDetails(req: Request, res: Response) {
  try {
    const rawUserId = req.params?.userId;
    const userId = typeof rawUserId === 'string' ? rawUserId.trim() : '';
    if (!userId || userId.length > 128) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Valid userId is required',
      });
    }

    const [dbUser, clerkUser, submissions, allPods] = await Promise.all([
      userService.findById(userId),
      userService.getDetailedUserById(userId),
      submissionService.getSubmissions(userId, undefined),
      containerService.getAllNotebookPods().catch((err) => {
        logger.warn('Failed to fetch active pods for admin user details', {
          userId,
          error: serializeError(err),
        });
        return [];
      }),
    ]);

    if (!dbUser && !clerkUser) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'User not found',
      });
    }

    const activeSessions = allPods
      .filter((pod) => pod.userId === userId)
      .map((pod) => ({
        sessionId: pod.sessionId,
        problem: pod.problem,
        currentStatus: pod.currentStatus,
        ready: pod.ready,
        cpuMillicores: pod.cpuMillicores,
        memoryMiB: pod.memoryMiB,
        uptimeSeconds: pod.uptimeSeconds,
        podName: pod.podName,
      }));

    const solvedSlugs = Array.from(
      new Set(
        submissions
          .filter((s) => s.status === 'ACCEPTED')
          .map((s) => s.problemSlug),
      ),
    );
    const attemptedSlugs = Array.from(
      new Set(submissions.map((s) => s.problemSlug)),
    );
    const acceptedCount = submissions.filter(
      (s) => s.status === 'ACCEPTED',
    ).length;

    res.status(200).json({
      success: true,
      data: {
        userId,
        existsInDatabase: Boolean(dbUser),
        username: clerkUser?.username ?? null,
        name: clerkUser?.name ?? null,
        email: clerkUser?.email ?? null,
        imageUrl: clerkUser?.imageUrl ?? null,
        role: clerkUser?.role ?? null,
        isMLCodeUser: clerkUser?.isMLCodeUser ?? Boolean(dbUser),
        createdAt: clerkUser?.createdAt ?? null,
        lastSignInAt: clerkUser?.lastSignInAt ?? null,
        stats: {
          totalSubmissions: submissions.length,
          acceptedSubmissions: acceptedCount,
          acceptanceRate:
            submissions.length > 0
              ? Math.round((acceptedCount / submissions.length) * 1000) / 10
              : 0,
          solvedProblemsCount: solvedSlugs.length,
          attemptedProblemsCount: attemptedSlugs.length,
          solvedSlugs,
          attemptedSlugs,
        },
        activeSessions,
        recentSubmissions: submissions.slice(0, 30),
      },
      message: 'User details fetched successfully',
    });
  } catch (err) {
    logger.error('Failed to fetch admin user details', {
      adminUserId: req.userId,
      targetUserId: req.params?.userId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while getting user details',
    });
  }
}

export async function getClusterAnalytics(req: Request, res: Response) {
  try {
    const clusterAnalytics = await containerService.getClusterAnalytics();

    logger.info('Cluster analytics fetched', {
      adminUserId: req.userId,
      totalNodes: clusterAnalytics.summary.totalNodes,
      readyNodes: clusterAnalytics.summary.readyNodes,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      success: true,
      data: {
        ...clusterAnalytics,
        generatedAt: new Date().toISOString(),
      },
      message: 'Cluster Nodes Analytics & Metrics',
    });
  } catch (err) {
    logger.error('Failed to fetch cluster analytics', {
      adminUserId: req.userId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while getting cluster analytics',
    });
  }
}
