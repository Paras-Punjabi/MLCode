import * as k8s from '@kubernetes/client-node';
import { config } from '../../../packages/config';
import { createLogger, serializeError } from '../../../packages/logger';
import {
  extractPodMetricMap,
  isK8sNotFoundError,
  parseCpuToMillicores,
  parseMemoryToMiB,
} from '../utils/k8s-metrics.utils';
import {
  getDeploymentManifestJSON,
  getServiceManifestJSON,
} from '../utils/k8s-manifest.utils';
import type {
  ClusterAnalyticsPayload,
  ClusterNodeAnalytics,
  ClusterNodeCondition,
  ClusterNodeMetric,
  NotebookPodSummary,
} from '../../../packages/common';

export type {
  ClusterAnalyticsPayload,
  ClusterNodeAnalytics,
  ClusterNodeCondition,
  ClusterNodeMetric,
  NotebookPodSummary,
};

const logger = createLogger('container-service');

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

  private async getActiveSessionIds(): Promise<Set<string>> {
    const services = await this.coreV1API.listNamespacedService({
      namespace: this.namespace,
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

    await this.coreV1API
      .deleteCollectionNamespacedPod({
        namespace: this.namespace,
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
      if (item.metadata?.deletionTimestamp) return;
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
    const [podList, podMetrics, activeSessionIds] = await Promise.all([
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
      this.getActiveSessionIds().catch(() => null),
    ]);

    const podMetricMap = extractPodMetricMap(podMetrics);
    return podList.items
      .filter((pod) => {
        if (pod.metadata?.deletionTimestamp) return false;
        const sid = pod.metadata?.labels?.['sessionId'];
        if (activeSessionIds && sid && !activeSessionIds.has(sid)) {
          return false;
        }
        return true;
      })
      .map((pod) => this.mapPodSummary(pod, podMetricMap));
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

  async getClusterAnalytics(): Promise<ClusterAnalyticsPayload> {
    const [nodeList, nodeMetrics, notebookPods, allPodsList, activeSessionIds] =
      await Promise.all([
        this.coreV1API.listNode().catch((err) => {
          logger.warn('Unable to list k8s nodes', {
            error: serializeError(err),
          });
          return null;
        }),
        this.metricsClient.getNodeMetrics().catch((err) => {
          logger.warn('Unable to fetch node metrics from metrics-server', {
            error: serializeError(err),
          });
          return null;
        }),
        this.coreV1API
          .listNamespacedPod({
            namespace: this.namespace,
            labelSelector: 'pod=mlcode-pod',
          })
          .catch(() => null),
        this.coreV1API.listPodForAllNamespaces().catch(() => null),
        this.getActiveSessionIds().catch(() => null),
      ]);

    const activeNotebookPods = (notebookPods?.items ?? []).filter((pod) => {
      if (pod.metadata?.deletionTimestamp) return false;
      const sid = pod.metadata?.labels?.['sessionId'];
      if (activeSessionIds && sid && !activeSessionIds.has(sid)) return false;
      return true;
    });

    const metricByNode = new Map<
      string,
      { cpuMillicores: number | null; memoryMiB: number | null }
    >();
    for (const item of nodeMetrics?.items ?? []) {
      metricByNode.set(item.metadata.name, {
        cpuMillicores: parseCpuToMillicores(item.usage?.cpu),
        memoryMiB: parseMemoryToMiB(item.usage?.memory),
      });
    }

    const notebookCountByNode = new Map<string, number>();
    for (const pod of activeNotebookPods) {
      const nName = pod.spec?.nodeName;
      if (nName) {
        notebookCountByNode.set(
          nName,
          (notebookCountByNode.get(nName) ?? 0) + 1,
        );
      }
    }

    const podAggByNode = new Map<
      string,
      { totalPods: number; cpuReq: number; memReq: number }
    >();
    const podsSource = allPodsList?.items ?? null;
    if (podsSource) {
      for (const pod of podsSource) {
        if (pod.metadata?.deletionTimestamp) continue;
        const nName = pod.spec?.nodeName;
        if (!nName) continue;
        const phase = pod.status?.phase;
        if (phase === 'Succeeded' || phase === 'Failed') continue;
        const existing = podAggByNode.get(nName) ?? {
          totalPods: 0,
          cpuReq: 0,
          memReq: 0,
        };
        existing.totalPods += 1;
        for (const container of pod.spec?.containers ?? []) {
          existing.cpuReq +=
            parseCpuToMillicores(container.resources?.requests?.cpu) ?? 0;
          existing.memReq +=
            parseMemoryToMiB(container.resources?.requests?.memory) ?? 0;
        }
        podAggByNode.set(nName, existing);
      }
    }

    const nodes: ClusterNodeAnalytics[] = (nodeList?.items ?? []).map(
      (node) => {
        const name = node.metadata?.name ?? 'unknown';
        const labels = node.metadata?.labels ?? {};
        const roles = Object.keys(labels)
          .filter(
            (key) =>
              key.startsWith('node-role.kubernetes.io/') ||
              key === 'kubernetes.io/role',
          )
          .map((key) =>
            key === 'kubernetes.io/role'
              ? labels[key]
              : key.replace('node-role.kubernetes.io/', ''),
          )
          .filter(Boolean);

        const usage = metricByNode.get(name);
        const cpuAlloc = parseCpuToMillicores(node.status?.allocatable?.cpu);
        const cpuCap = parseCpuToMillicores(node.status?.capacity?.cpu);
        const memAlloc = parseMemoryToMiB(node.status?.allocatable?.memory);
        const memCap = parseMemoryToMiB(node.status?.capacity?.memory);
        const ephemeralStorageMiB = parseMemoryToMiB(
          node.status?.allocatable?.['ephemeral-storage'],
        );
        const podsCapacityRaw = node.status?.allocatable?.pods;
        const podsCapacity = podsCapacityRaw
          ? Number.parseInt(podsCapacityRaw, 10)
          : null;

        const cpuUsed = usage?.cpuMillicores ?? null;
        const memUsed = usage?.memoryMiB ?? null;
        const conditions: ClusterNodeCondition[] = (
          node.status?.conditions ?? []
        ).map((c) => ({
          type: c.type,
          status: c.status,
          reason: c.reason ?? null,
          message: c.message ?? null,
          lastTransitionTime: c.lastTransitionTime
            ? new Date(c.lastTransitionTime).toISOString()
            : null,
        }));
        const readyCond = conditions.find((c) => c.type === 'Ready');
        const hasPressure = conditions.some(
          (c) =>
            ['MemoryPressure', 'DiskPressure', 'PIDPressure'].includes(
              c.type,
            ) && c.status === 'True',
        );

        const internalIP =
          node.status?.addresses?.find((a) => a.type === 'InternalIP')
            ?.address ?? null;
        const createdAt = node.metadata?.creationTimestamp
          ? new Date(node.metadata.creationTimestamp).toISOString()
          : null;
        const ageSeconds = createdAt
          ? Math.max(0, Math.floor((Date.now() - Date.parse(createdAt)) / 1000))
          : null;

        const agg = podAggByNode.get(name);

        return {
          name,
          status: readyCond?.status === 'True' ? 'Ready' : 'NotReady',
          unschedulable: Boolean(node.spec?.unschedulable),
          roles: roles.length > 0 ? roles : ['worker'],
          internalIP,
          cpuMillicores: cpuUsed,
          cpuAllocatableMillicores: cpuAlloc,
          cpuCapacityMillicores: cpuCap,
          cpuRequestedMillicores: agg ? Math.round(agg.cpuReq * 100) / 100 : 0,
          cpuPercent:
            cpuUsed !== null && cpuAlloc && cpuAlloc > 0
              ? Math.round((cpuUsed / cpuAlloc) * 1000) / 10
              : null,
          memoryMiB: memUsed,
          memoryAllocatableMiB: memAlloc,
          memoryCapacityMiB: memCap,
          memoryRequestedMiB: agg ? Math.round(agg.memReq * 10) / 10 : 0,
          memoryPercent:
            memUsed !== null && memAlloc && memAlloc > 0
              ? Math.round((memUsed / memAlloc) * 1000) / 10
              : null,
          ephemeralStorageMiB,
          podsCapacity: Number.isFinite(podsCapacity) ? podsCapacity : null,
          notebookPodCount: notebookCountByNode.get(name) ?? 0,
          totalPodCount: podsSource ? (agg?.totalPods ?? 0) : null,
          ageSeconds,
          createdAt,
          kubeletVersion: node.status?.nodeInfo?.kubeletVersion ?? null,
          osImage: node.status?.nodeInfo?.osImage ?? null,
          architecture: node.status?.nodeInfo?.architecture ?? null,
          containerRuntimeVersion:
            node.status?.nodeInfo?.containerRuntimeVersion ?? null,
          kernelVersion: node.status?.nodeInfo?.kernelVersion ?? null,
          conditions,
          hasPressure,
        };
      },
    );

    const readyNodes = nodes.filter((n) => n.status === 'Ready').length;
    const cordonedNodes = nodes.filter((n) => n.unschedulable).length;
    const pressureNodes = nodes.filter((n) => n.hasPressure).length;
    const totalCpuUsedMillicores =
      Math.round(nodes.reduce((acc, n) => acc + (n.cpuMillicores ?? 0), 0) * 100) /
      100;
    const totalCpuAllocatableMillicores =
      Math.round(
        nodes.reduce((acc, n) => acc + (n.cpuAllocatableMillicores ?? 0), 0) *
          100,
      ) / 100;
    const totalMemoryUsedMiB =
      Math.round(nodes.reduce((acc, n) => acc + (n.memoryMiB ?? 0), 0) * 10) /
      10;
    const totalMemoryAllocatableMiB =
      Math.round(
        nodes.reduce((acc, n) => acc + (n.memoryAllocatableMiB ?? 0), 0) * 10,
      ) / 10;

    return {
      summary: {
        totalNodes: nodes.length,
        readyNodes,
        notReadyNodes: nodes.length - readyNodes,
        cordonedNodes,
        pressureNodes,
        totalCpuUsedMillicores,
        totalCpuAllocatableMillicores,
        clusterCpuPercent:
          totalCpuAllocatableMillicores > 0
            ? Math.round(
                (totalCpuUsedMillicores / totalCpuAllocatableMillicores) * 1000,
              ) / 10
            : null,
        totalMemoryUsedMiB,
        totalMemoryAllocatableMiB,
        clusterMemoryPercent:
          totalMemoryAllocatableMiB > 0
            ? Math.round(
                (totalMemoryUsedMiB / totalMemoryAllocatableMiB) * 1000,
              ) / 10
            : null,
        totalNotebookPods: activeNotebookPods.length,
        totalClusterPods: podsSource
          ? nodes.reduce((acc, n) => acc + (n.totalPodCount ?? 0), 0)
          : null,
        totalPodCapacity: nodes.reduce(
          (acc, n) => acc + (n.podsCapacity ?? 0),
          0,
        ),
      },
      nodes,
    };
  }

  async getNotebookPodDetails(sessionId: string) {
    const [podList, podMetrics] = await Promise.all([
      this.coreV1API.listNamespacedPod({
        namespace: this.namespace,
        labelSelector: `sessionId=${sessionId}`,
      }),
      this.metricsClient.getPodMetrics(this.namespace).catch(() => null),
    ]);

    const activePods = podList.items.filter(
      (pod) => !pod.metadata?.deletionTimestamp,
    );
    if (activePods.length === 0) {
      return null;
    }

    const pod = activePods[0];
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
