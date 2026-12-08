import { createLogger, serializeError } from '../../../packages/logger';
import {
  extractPodMetricMap,
  parseCpuToMillicores,
  parseMemoryToMiB,
} from '../utils/k8s-metrics.utils';
import {
  coreV1API,
  getActiveSessionIds,
  getSessionMeta as getSharedSessionMeta,
  K8S_NAMESPACE,
  mapPodSummary,
  metricsClient,
  stopNotebookPodResources,
} from '../utils/k8s-pod.utils';
import type {
  ClusterAnalyticsPayload,
  ClusterNodeAnalytics,
  ClusterNodeCondition,
  ClusterNodeMetric,
  NotebookPodSummary,
} from '../../../packages/common';

const logger = createLogger('container-internal-service');

/**
 * Internal Kubernetes cluster, pod telemetry, session lookup, and teardown operations.
 */
export default class InternalContainerService {
  async getSessionMeta(
    sessionId: string,
  ): Promise<{ ownerId: string | null; problemSlug: string | null }> {
    return getSharedSessionMeta(sessionId);
  }

  async stopNotebookPod(sessionId: string) {
    return stopNotebookPodResources(sessionId);
  }

  async getAllNotebookPods(): Promise<NotebookPodSummary[]> {
    const [podList, podMetrics, activeSessionIds] = await Promise.all([
      coreV1API.listNamespacedPod({
        namespace: K8S_NAMESPACE,
        labelSelector: 'pod=mlcode-pod',
      }),
      metricsClient.getPodMetrics(K8S_NAMESPACE).catch((err) => {
        logger.warn('Unable to fetch pod metrics from metrics-server', {
          error: serializeError(err),
        });
        return null;
      }),
      getActiveSessionIds().catch(() => null),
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
      .map((pod) => mapPodSummary(pod, podMetricMap));
  }

  async getClusterNodesMetrics(
    pods: NotebookPodSummary[],
  ): Promise<ClusterNodeMetric[]> {
    const [nodeList, nodeMetrics] = await Promise.all([
      coreV1API.listNode().catch((err) => {
        logger.warn('Unable to list k8s nodes', { error: serializeError(err) });
        return null;
      }),
      metricsClient.getNodeMetrics().catch((err) => {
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
        coreV1API.listNode().catch((err) => {
          logger.warn('Unable to list k8s nodes', {
            error: serializeError(err),
          });
          return null;
        }),
        metricsClient.getNodeMetrics().catch((err) => {
          logger.warn('Unable to fetch node metrics from metrics-server', {
            error: serializeError(err),
          });
          return null;
        }),
        coreV1API
          .listNamespacedPod({
            namespace: K8S_NAMESPACE,
            labelSelector: 'pod=mlcode-pod',
          })
          .catch(() => null),
        coreV1API.listPodForAllNamespaces().catch(() => null),
        getActiveSessionIds().catch(() => null),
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
      coreV1API.listNamespacedPod({
        namespace: K8S_NAMESPACE,
        labelSelector: `sessionId=${sessionId}`,
      }),
      metricsClient.getPodMetrics(K8S_NAMESPACE).catch(() => null),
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
    const summary = mapPodSummary(pod, podMetricMap);

    const [eventsResp, logsResp] = await Promise.all([
      podName
        ? coreV1API
            .listNamespacedEvent({
              namespace: K8S_NAMESPACE,
              fieldSelector: `involvedObject.name=${podName}`,
            })
            .catch(() => null)
        : Promise.resolve(null),
      podName
        ? coreV1API
            .readNamespacedPodLog({
              name: podName,
              namespace: K8S_NAMESPACE,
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
