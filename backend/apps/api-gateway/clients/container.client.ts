import type {
  ClusterAnalyticsPayload,
  ClusterNodeMetric,
  NotebookPodSummary,
} from '../../../packages/common';
import {
  InternalServiceError,
  requestInternalService,
} from './internal-http.client';

class ContainerServiceClient {
  async getAllNotebookPods(): Promise<NotebookPodSummary[]> {
    return await requestInternalService<NotebookPodSummary[]>(
      'container-service',
      '/internal/containers/pods',
    );
  }

  async getNotebookPodDetails(
    sessionId: string,
  ): Promise<NotebookPodSummary | null> {
    try {
      return await requestInternalService<NotebookPodSummary>(
        'container-service',
        `/internal/containers/pods/${encodeURIComponent(sessionId)}`,
      );
    } catch (err) {
      if (err instanceof InternalServiceError && err.statusCode === 404) {
        return null;
      }
      throw err;
    }
  }

  async getSessionInfo(
    sessionId: string,
  ): Promise<{ ownerId: string | null; problemSlug: string | null }> {
    const data = await requestInternalService<{
      ownerId: string | null;
      problemSlug?: string | null;
    }>(
      'container-service',
      `/internal/containers/pods/${encodeURIComponent(sessionId)}/owner`,
    );
    return {
      ownerId: data?.ownerId ?? null,
      problemSlug: data?.problemSlug ?? null,
    };
  }

  async getSessionOwner(sessionId: string): Promise<string | null> {
    const info = await this.getSessionInfo(sessionId);
    return info.ownerId;
  }

  async stopNotebookPod(sessionId: string): Promise<void> {
    await requestInternalService<{ sessionId: string }>(
      'container-service',
      `/internal/containers/pods/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    );
  }

  async getClusterAnalytics(): Promise<ClusterAnalyticsPayload> {
    return await requestInternalService<ClusterAnalyticsPayload>(
      'container-service',
      '/internal/containers/cluster/analytics',
    );
  }

  async getClusterNodesMetrics(
    pods?: NotebookPodSummary[],
  ): Promise<ClusterNodeMetric[]> {
    return await requestInternalService<ClusterNodeMetric[]>(
      'container-service',
      '/internal/containers/cluster/nodes-metrics',
      {
        method: 'POST',
        body: { pods },
      },
    );
  }
}

export default ContainerServiceClient;
