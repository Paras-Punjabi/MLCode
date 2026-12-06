import * as k8s from '@kubernetes/client-node';
import config from '../../configs/dotenv.config';
import { createLogger, serializeError } from '../../configs/logger.config';
import {
  extractPodMetricMap,
  isK8sNotFoundError,
  parseCpuToMillicores,
  parseMemoryToMiB,
} from '../utils/k8s-metrics.utils';
import {
  getDeploymentManifestJSON,
  getServiceManifestJSON,
} from '../utils/k8s-manifest';

const logger = createLogger('container-service');

export interface NotebookPodSummary {
  podName: string | undefined;
  userId: string | undefined;
  problem: string | undefined;
  sessionId: string | undefined;
  restartCount: number;
  startTime: Date | undefined;
  uptimeSeconds: number;
  currentStatus: string | undefined;
  ready: boolean;
  stateReason: string | null;
  stateMessage: string | null;
  nodeName: string | undefined;
  podIP: string | undefined;
  cpuMillicores: number | null;
  memoryMiB: number | null;
}

export interface ClusterNodeMetric {
  name: string;
  cpuMillicores: number | null;
  cpuCapacityMillicores: number | null;
  cpuPercent: number | null;
  memoryMiB: number | null;
  memoryCapacityMiB: number | null;
  memoryPercent: number | null;
  podCount: number;
  status: string;
}

export default class ContainerService {
  private k8sClient: k8s.KubeConfig;
  private coreV1API: k8s.CoreV1Api;
  private appsV1API: k8s.AppsV1Api;
  private metricsClient: k8s.Metrics;
  private namespace: string;
  private sessionOwnerCache = new Map<
    string,
    { ownerId: string; expiresAt: number }
  >();

  constructor() {
    this.k8sClient = new k8s.KubeConfig();
    if (config.DEVELOPMENT_MODE == 'local') {
      this.k8sClient.loadFromDefault();
    } else {
      this.k8sClient.loadFromCluster();
    }
    this.namespace = config.NAMESPACE;
    this.coreV1API = this.k8sClient.makeApiClient(k8s.CoreV1Api);
    this.appsV1API = this.k8sClient.makeApiClient(k8s.AppsV1Api);
    this.metricsClient = new k8s.Metrics(this.k8sClient);
  }

  async startNotebookPod(
    sessionId: string,
    userId: string,
    problemSlug: string,
  ) {
    const deploymentManifest = getDeploymentManifestJSON(
      this.namespace,
      sessionId,
      userId,
      problemSlug,
    );

    const serviceManifest = getServiceManifestJSON(
      this.namespace,
      sessionId,
      userId,
      problemSlug,
    );

    await this.appsV1API.createNamespacedDeployment({
      namespace: this.namespace,
      body: deploymentManifest as k8s.V1Deployment,
    });

    try {
      await this.coreV1API.createNamespacedService({
        namespace: this.namespace,
        body: serviceManifest as k8s.V1Service,
      });
    } catch (err) {
      logger.error(
        'Service creation failed after deployment creation, rolling back deployment',
        {
          sessionId,
          userId,
          problemSlug,
          error: serializeError(err),
        },
      );
      await this.appsV1API
        .deleteNamespacedDeployment({
          namespace: this.namespace,
          name: `notebook-deployment-${sessionId}`,
        })
        .catch((rollbackErr) => {
          logger.error('Failed to roll back orphaned deployment', {
            sessionId,
            error: serializeError(rollbackErr),
          });
        });
      throw err;
    }
  }

  async stopNotebookPod(sessionId: string) {
    this.sessionOwnerCache.delete(sessionId);

    try {
      await this.coreV1API.deleteNamespacedService({
        namespace: this.namespace,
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
      await this.appsV1API.deleteNamespacedDeployment({
        namespace: this.namespace,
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
  }

  async getNotebookPodStatus(sessionId: string) {
    const data = await this.coreV1API.listNamespacedPod({
      namespace: this.namespace,
      labelSelector: `app=notebook-pod-${sessionId}`,
    });

    if (data.items.length == 0) return null;

    const pod = data.items[0];
    const primaryStatus = pod.status?.containerStatuses?.[0];
    const stateReason =
      primaryStatus?.state?.waiting?.reason ??
      primaryStatus?.state?.terminated?.reason ??
      null;

    return {
      currentStatus: pod.status?.phase,
      ready: Boolean(primaryStatus?.ready),
      stateReason,
      startTime: pod.status?.startTime?.getTime(),
    };
  }

  async getSession(userId: string) {
    const data = await this.coreV1API.listNamespacedService({
      namespace: this.namespace,
      labelSelector: `userId=${userId}`,
    });

    const sessions: {
      userId: string | undefined;
      problemSlug: string | undefined;
      sessionId: string | undefined;
    }[] = [];

    data.items.forEach((item) => {
      sessions.push({
        sessionId: item.metadata?.labels?.['sessionId'],
        userId: item.metadata?.labels?.['userId'],
        problemSlug: item.metadata?.labels?.['problemSlug'],
      });
    });

    return sessions;
  }

  async getSessionOwner(sessionId: string): Promise<string | null> {
    const cached = this.sessionOwnerCache.get(sessionId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.ownerId;
    }

    const data = await this.coreV1API.listNamespacedService({
      namespace: this.namespace,
      labelSelector: `sessionId=${sessionId}`,
    });

    const ownerId = data.items[0]?.metadata?.labels?.['userId'] ?? null;
    if (ownerId) {
      this.sessionOwnerCache.set(sessionId, {
        ownerId,
        expiresAt: Date.now() + 15_000,
      });
    }
    return ownerId;
  }

  private mapPodSummary(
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

  async getAllNotebookPods(): Promise<NotebookPodSummary[]> {
    const [podList, podMetrics] = await Promise.all([
      this.coreV1API.listNamespacedPod({
        namespace: this.namespace,
        labelSelector: 'pod=mlcode-pod',
      }),
      this.metricsClient.getPodMetrics(this.namespace).catch((err) => {
        logger.warn('Unable to fetch pod metrics from metrics-server', {
          error: serializeError(err),
        });
        return null;
      }),
    ]);

    const podMetricMap = extractPodMetricMap(podMetrics);
    return podList.items.map((pod) => this.mapPodSummary(pod, podMetricMap));
  }

  async getClusterNodesMetrics(
    pods: NotebookPodSummary[],
  ): Promise<ClusterNodeMetric[]> {
    const [nodeList, nodeMetrics] = await Promise.all([
      this.coreV1API.listNode().catch((err) => {
        logger.warn('Unable to list k8s nodes', { error: serializeError(err) });
        return null;
      }),
      this.metricsClient.getNodeMetrics().catch((err) => {
        logger.warn('Unable to fetch node metrics from metrics-server', {
          error: serializeError(err),
        });
        return null;
      }),
    ]);

    const metricByNode = new Map<
      string,
      { cpuMillicores: number | null; memoryMiB: number | null }
    >();
    if (nodeMetrics?.items) {
      for (const item of nodeMetrics.items) {
        metricByNode.set(item.metadata.name, {
          cpuMillicores: parseCpuToMillicores(item.usage?.cpu),
          memoryMiB: parseMemoryToMiB(item.usage?.memory),
        });
      }
    }

    const podCountByNode = new Map<string, number>();
    for (const p of pods) {
      if (p.nodeName) {
        podCountByNode.set(p.nodeName, (podCountByNode.get(p.nodeName) ?? 0) + 1);
      }
    }

    return (nodeList?.items ?? []).map((node) => {
      const name = node.metadata?.name ?? 'unknown';
      const usage = metricByNode.get(name);
      const cpuCap = parseCpuToMillicores(node.status?.allocatable?.cpu);
      const memCap = parseMemoryToMiB(node.status?.allocatable?.memory);
      const cpuUsed = usage?.cpuMillicores ?? null;
      const memUsed = usage?.memoryMiB ?? null;
      const readyCond = node.status?.conditions?.find(
        (c) => c.type === 'Ready',
      );

      return {
        name,
        cpuMillicores: cpuUsed,
        cpuCapacityMillicores: cpuCap,
        cpuPercent:
          cpuUsed !== null && cpuCap && cpuCap > 0
            ? Math.round((cpuUsed / cpuCap) * 1000) / 10
            : null,
        memoryMiB: memUsed,
        memoryCapacityMiB: memCap,
        memoryPercent:
          memUsed !== null && memCap && memCap > 0
            ? Math.round((memUsed / memCap) * 1000) / 10
            : null,
        podCount: podCountByNode.get(name) ?? 0,
        status: readyCond?.status === 'True' ? 'Ready' : 'NotReady',
      };
    });
  }

  async getNotebookPodDetails(sessionId: string) {
    const [podList, podMetrics] = await Promise.all([
      this.coreV1API.listNamespacedPod({
        namespace: this.namespace,
        labelSelector: `sessionId=${sessionId}`,
      }),
      this.metricsClient.getPodMetrics(this.namespace).catch(() => null),
    ]);

    if (podList.items.length === 0) {
      return null;
    }

    const pod = podList.items[0];
    const podName = pod.metadata?.name;
    const podMetricMap = extractPodMetricMap(podMetrics);
    const summary = this.mapPodSummary(pod, podMetricMap);

    const [eventsResp, logsResp] = await Promise.all([
      podName
        ? this.coreV1API
            .listNamespacedEvent({
              namespace: this.namespace,
              fieldSelector: `involvedObject.name=${podName}`,
            })
            .catch(() => null)
        : Promise.resolve(null),
      podName
        ? this.coreV1API
            .readNamespacedPodLog({
              name: podName,
              namespace: this.namespace,
              tailLines: 80,
              timestamps: true,
            })
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const conditions = (pod.status?.conditions ?? []).map((c) => ({
      type: c.type,
      status: c.status,
      reason: c.reason ?? null,
      message: c.message ?? null,
      lastTransitionTime: c.lastTransitionTime ?? null,
    }));

    const events = (eventsResp?.items ?? [])
      .slice(-15)
      .reverse()
      .map((ev) => ({
        type: ev.type ?? 'Normal',
        reason: ev.reason ?? '',
        message: ev.message ?? '',
        count: ev.count ?? 1,
        lastTimestamp: ev.lastTimestamp ?? ev.eventTime ?? null,
      }));

    const logs = typeof logsResp === 'string' ? logsResp : '';

    return {
      ...summary,
      conditions,
      events,
      logs,
    };
  }
}
