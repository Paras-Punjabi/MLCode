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

export interface ClusterNodeCondition {
  type: string;
  status: string;
  reason: string | null;
  message: string | null;
  lastTransitionTime: string | null;
}

export interface ClusterNodeAnalytics {
  name: string;
  status: 'Ready' | 'NotReady';
  unschedulable: boolean;
  roles: string[];
  internalIP: string | null;
  cpuMillicores: number | null;
  cpuAllocatableMillicores: number | null;
  cpuCapacityMillicores: number | null;
  cpuRequestedMillicores: number;
  cpuPercent: number | null;
  memoryMiB: number | null;
  memoryAllocatableMiB: number | null;
  memoryCapacityMiB: number | null;
  memoryRequestedMiB: number;
  memoryPercent: number | null;
  ephemeralStorageMiB: number | null;
  podsCapacity: number | null;
  notebookPodCount: number;
  totalPodCount: number | null;
  ageSeconds: number | null;
  createdAt: string | null;
  kubeletVersion: string | null;
  osImage: string | null;
  architecture: string | null;
  containerRuntimeVersion: string | null;
  kernelVersion: string | null;
  conditions: ClusterNodeCondition[];
  hasPressure: boolean;
}

export interface ClusterAnalyticsPayload {
  summary: {
    totalNodes: number;
    readyNodes: number;
    notReadyNodes: number;
    cordonedNodes: number;
    pressureNodes: number;
    totalCpuUsedMillicores: number;
    totalCpuAllocatableMillicores: number;
    clusterCpuPercent: number | null;
    totalMemoryUsedMiB: number;
    totalMemoryAllocatableMiB: number;
    clusterMemoryPercent: number | null;
    totalNotebookPods: number;
    totalClusterPods: number | null;
    totalPodCapacity: number;
  };
  nodes: ClusterNodeAnalytics[];
}
