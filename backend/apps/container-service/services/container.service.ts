import * as k8s from '@kubernetes/client-node';
import { requestInternalService } from '../../../packages/common';
import { createLogger, serializeError } from '../../../packages/logger';
import {
  getDeploymentManifestJSON,
  getServiceManifestJSON,
  type NotebookProblemMetadata,
} from '../utils/k8s-manifest.utils';
import {
  appsV1API,
  coreV1API,
  getSessionMeta,
  K8S_NAMESPACE,
  stopNotebookPodResources,
} from '../utils/k8s-pod.utils';

const logger = createLogger('container-service');

export default class ContainerService {
  private async fetchProblemMetadata(
    problemSlug: string,
  ): Promise<NotebookProblemMetadata | null> {
    try {
      const item = await requestInternalService<{
        problemName?: string;
        problemNumber?: number;
        problemLevel?: string;
        problemTags?: string;
        problemDesc?: string;
      }>('problem-service', `/${encodeURIComponent(problemSlug)}`, {
        timeoutMs: 2500,
      });
      if (!item?.problemName) return null;

      return {
        problemTitle: item.problemName,
        problemNumber: item.problemNumber,
        problemLevel: item.problemLevel,
        problemTags: item.problemTags,
        problemDesc: item.problemDesc,
      };
    } catch (err) {
      logger.warn('Could not fetch problem metadata for notebook workspace', {
        problemSlug,
        error: serializeError(err),
      });
      return null;
    }
  }

  async startNotebookPod(
    sessionId: string,
    userId: string,
    problemSlug: string,
  ) {
    const problemMeta = await this.fetchProblemMetadata(problemSlug);

    const deploymentManifest = getDeploymentManifestJSON(
      K8S_NAMESPACE,
      sessionId,
      userId,
      problemSlug,
      problemMeta,
    );

    const serviceManifest = getServiceManifestJSON(
      K8S_NAMESPACE,
      sessionId,
      userId,
      problemSlug,
    );

    await appsV1API.createNamespacedDeployment({
      namespace: K8S_NAMESPACE,
      body: deploymentManifest as k8s.V1Deployment,
    });

    try {
      await coreV1API.createNamespacedService({
        namespace: K8S_NAMESPACE,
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
      await appsV1API
        .deleteNamespacedDeployment({
          namespace: K8S_NAMESPACE,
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
    return stopNotebookPodResources(sessionId);
  }

  async getNotebookPodStatus(sessionId: string) {
    const data = await coreV1API.listNamespacedPod({
      namespace: K8S_NAMESPACE,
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
    const data = await coreV1API.listNamespacedService({
      namespace: K8S_NAMESPACE,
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
    const meta = await getSessionMeta(sessionId);
    return meta.ownerId;
  }
}
