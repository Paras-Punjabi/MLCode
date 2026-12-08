import * as k8s from '@kubernetes/client-node';
import { config } from '../../../packages/config';
import { createLogger, serializeError } from '../../../packages/logger';
import { isK8sNotFoundError } from './k8s-metrics.utils';
import type { NotebookPodSummary } from '../../../packages/common';

const logger = createLogger('container-k8s-utils');

const k8sClient = new k8s.KubeConfig();
if (config.DEVELOPMENT_MODE == 'local') {
  k8sClient.loadFromDefault();
} else {
  k8sClient.loadFromCluster();
}

export const K8S_NAMESPACE = config.NAMESPACE;
export const coreV1API = k8sClient.makeApiClient(k8s.CoreV1Api);
export const appsV1API = k8sClient.makeApiClient(k8s.AppsV1Api);
export const metricsClient = new k8s.Metrics(k8sClient);

const sessionOwnerCache = new Map<
  string,
  { ownerId: string; problemSlug: string | null; expiresAt: number }
>();

/**
 * Lists active notebook session IDs whose Kubernetes Services are not terminating.
 */
export async function getActiveSessionIds(): Promise<Set<string>> {
  const services = await coreV1API.listNamespacedService({
    namespace: K8S_NAMESPACE,
    labelSelector: 'sessionId',
  });

  const activeIds = new Set<string>();
  for (const svc of services.items) {
    if (svc.metadata?.deletionTimestamp) continue;
    const sid = svc.metadata?.labels?.['sessionId'];
    if (sid) activeIds.add(sid);
  }
  return activeIds;
}

/**
 * Resolves owner userId and problemSlug for a notebook session with short-lived caching.
 */
export async function getSessionMeta(
  sessionId: string,
): Promise<{ ownerId: string | null; problemSlug: string | null }> {
  const cached = sessionOwnerCache.get(sessionId);
  if (cached && cached.expiresAt > Date.now()) {
    return { ownerId: cached.ownerId, problemSlug: cached.problemSlug };
  }

  const data = await coreV1API.listNamespacedService({
    namespace: K8S_NAMESPACE,
    labelSelector: `sessionId=${sessionId}`,
  });

  const labels = data.items[0]?.metadata?.labels;
  const ownerId = labels?.['userId'] ?? null;
  const problemSlug = labels?.['problemSlug'] ?? null;
  if (ownerId) {
    sessionOwnerCache.set(sessionId, {
      ownerId,
      problemSlug,
      expiresAt: Date.now() + 15_000,
    });
  }
  return { ownerId, problemSlug };
}

/**
 * Deletes a notebook session's Service, Deployment, and Pods while invalidating shared cache.
 */
export async function stopNotebookPodResources(sessionId: string) {
  sessionOwnerCache.delete(sessionId);

  try {
    await coreV1API.deleteNamespacedService({
      namespace: K8S_NAMESPACE,
      name: `notebook-service-${sessionId}`,
    });
  } catch (err) {
    if (!isK8sNotFoundError(err)) {
      logger.warn('Delete notebook service warning', {
        sessionId,
        error: serializeError(err),
      });
    }
  }

  try {
    await appsV1API.deleteNamespacedDeployment({
      namespace: K8S_NAMESPACE,
      name: `notebook-deployment-${sessionId}`,
    });
  } catch (err) {
    if (!isK8sNotFoundError(err)) {
      throw err;
    }
    logger.warn('Notebook deployment already missing during stop', {
      sessionId,
    });
  }

  await coreV1API
    .deleteCollectionNamespacedPod({
      namespace: K8S_NAMESPACE,
      labelSelector: `sessionId=${sessionId}`,
    })
    .catch((err) => {
      if (!isK8sNotFoundError(err)) {
        logger.warn('Delete notebook pod collection warning', {
          sessionId,
          error: serializeError(err),
        });
      }
    });
}

/**
 * Maps a Kubernetes Pod resource and optional metrics sample into a NotebookPodSummary.
 */
export function mapPodSummary(
  pod: k8s.V1Pod,
  podMetricMap: Map<
    string,
    { cpuMillicores: number | null; memoryMiB: number | null }
  >,
): NotebookPodSummary {
  const podName = pod.metadata?.name;
  const sessionId = pod.metadata?.labels?.['sessionId'];
  const statuses = pod.status?.containerStatuses ?? [];
  const restartCount = statuses.reduce(
    (count, item) => count + (item?.restartCount ?? 0),
    0,
  );
  const ready = statuses.length > 0 && statuses.every((s) => Boolean(s.ready));
  const primaryStatus = statuses[0];
  const stateReason =
    primaryStatus?.state?.waiting?.reason ??
    primaryStatus?.state?.terminated?.reason ??
    (!ready && primaryStatus?.lastState?.terminated?.reason
      ? primaryStatus.lastState.terminated.reason
      : null);
  const stateMessage =
    primaryStatus?.state?.waiting?.message ??
    primaryStatus?.state?.terminated?.message ??
    null;

  const startTime = pod.status?.startTime;
  const uptimeSeconds = startTime
    ? Math.max(
        0,
        Math.floor((Date.now() - new Date(startTime).getTime()) / 1000),
      )
    : 0;
  const metric = podName ? podMetricMap.get(podName) : undefined;

  return {
    podName,
    userId: pod.metadata?.labels?.userId,
    problem: pod.metadata?.labels?.problemSlug,
    sessionId,
    restartCount,
    startTime,
    uptimeSeconds,
    currentStatus: pod.status?.phase,
    ready,
    stateReason,
    stateMessage,
    nodeName: pod.spec?.nodeName,
    podIP: pod.status?.podIP,
    cpuMillicores: metric?.cpuMillicores ?? null,
    memoryMiB: metric?.memoryMiB ?? null,
  };
}
