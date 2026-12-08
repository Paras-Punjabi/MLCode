import { config } from '../../../packages/config';
import { V1Deployment, V1EnvVar, V1Service } from '@kubernetes/client-node';

export interface NotebookProblemMetadata {
  problemTitle?: string;
  problemNumber?: number;
  problemLevel?: string;
  problemTags?: string;
  problemDesc?: string;
}

export function getDeploymentManifestJSON(
  namespace: string,
  sessionId: string,
  userId: string,
  problemSlug: string,
  problemMeta?: NotebookProblemMetadata | null,
): V1Deployment {
  const extraProblemEnv: V1EnvVar[] = [];
  if (problemMeta?.problemTitle) {
    extraProblemEnv.push({
      name: 'PROBLEM_TITLE',
      value: problemMeta.problemTitle,
    });
  }
  if (
    typeof problemMeta?.problemNumber === 'number' &&
    Number.isFinite(problemMeta.problemNumber)
  ) {
    extraProblemEnv.push({
      name: 'PROBLEM_NUMBER',
      value: String(problemMeta.problemNumber),
    });
  }
  if (problemMeta?.problemLevel) {
    extraProblemEnv.push({
      name: 'PROBLEM_LEVEL',
      value: problemMeta.problemLevel,
    });
  }
  if (problemMeta?.problemTags) {
    extraProblemEnv.push({
      name: 'PROBLEM_TAGS',
      value: problemMeta.problemTags,
    });
  }
  if (problemMeta?.problemDesc) {
    extraProblemEnv.push({
      name: 'PROBLEM_DESC',
      value: problemMeta.problemDesc.slice(0, 16000),
    });
  }
  return {
    kind: 'Deployment',
    apiVersion: 'apps/v1',
    metadata: {
      name: `notebook-deployment-${sessionId}`,
      namespace: namespace,
      labels: {
        sessionId: sessionId,
        userId: userId,
        problemSlug: problemSlug,
      },
    },
    spec: {
      replicas: 1,
      selector: {
        matchLabels: {
          app: `notebook-pod-${sessionId}`,
          pod: 'mlcode-pod',
          sessionId: sessionId,
        },
      },
      template: {
        metadata: {
          labels: {
            app: `notebook-pod-${sessionId}`,
            pod: 'mlcode-pod',
            sessionId: sessionId,
            userId: userId,
            problemSlug: problemSlug,
          },
        },
        spec: {
          containers: [
            {
              name: `notebook-pod-${sessionId}`,
              image: config.NOTEBOOK_DOCKER_IMAGE,
              imagePullPolicy:
                config.DEVELOPMENT_MODE === 'local' ? 'IfNotPresent' : 'Always',
              resources: {
                requests: {
                  cpu: '250m',
                  memory: '512Mi',
                },
                limits: {
                  cpu: '1000m',
                  memory: '2Gi',
                },
              },
              env: [
                {
                  name: 'MINIO_ACCESS_KEY',
                  valueFrom: {
                    configMapKeyRef: {
                      name: 'minio-config',
                      key: 'MINIO_ACCESS_KEY',
                    },
                  },
                },
                {
                  name: 'MINIO_SECRET_KEY',
                  valueFrom: {
                    configMapKeyRef: {
                      name: 'minio-config',
                      key: 'MINIO_SECRET_KEY',
                    },
                  },
                },
                {
                  name: 'USER_ID',
                  value: userId,
                },
                {
                  name: 'PROBLEM_ID',
                  value: problemSlug,
                },
                {
                  name: 'SESSION_ID',
                  value: sessionId,
                },
                {
                  name: 'MINIO_ENDPOINT',
                  value: 'minio:9000',
                },
                ...extraProblemEnv,
              ],
              ports: [
                {
                  containerPort: 8888,
                },
              ],
            },
          ],
        },
      },
    },
  };
}

export function getServiceManifestJSON(
  namespace: string,
  sessionId: string,
  userId: string,
  problemSlug: string
): V1Service {
  return {
    apiVersion: 'v1',
    kind: 'Service',
    metadata: {
      name: `notebook-service-${sessionId}`,
      namespace: namespace,
      labels: {
        sessionId: sessionId,
        userId: userId,
        problemSlug: problemSlug,
      },
    },
    spec: {
      type: 'ClusterIP',
      selector: {
        app: `notebook-pod-${sessionId}`,
        pod: 'mlcode-pod',
        sessionId: sessionId,
        userId: userId,
        problemSlug: problemSlug,
      },
      ports: [
        {
          port: 8888,
          targetPort: 8888,
        },
      ],
    },
  };
}
