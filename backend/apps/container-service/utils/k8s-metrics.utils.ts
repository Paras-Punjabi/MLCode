import * as k8s from '@kubernetes/client-node';

export function parseCpuToMillicores(cpu?: string): number | null {
  if (!cpu) return null;
  const trimmed = cpu.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith('n')) {
    const val = Number(trimmed.slice(0, -1));
    return Number.isFinite(val)
      ? Math.round((val / 1_000_000) * 100) / 100
      : null;
  }
  if (trimmed.endsWith('u')) {
    const val = Number(trimmed.slice(0, -1));
    return Number.isFinite(val) ? Math.round((val / 1_000) * 100) / 100 : null;
  }
  if (trimmed.endsWith('m')) {
    const numStr = trimmed.slice(0, -1);
    if (!numStr) return null;
    const val = Number(numStr);
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : null;
  }
  const cores = Number(trimmed);
  return Number.isFinite(cores)
    ? Math.round(cores * 1000 * 100) / 100
    : null;
}

export function parseMemoryToMiB(mem?: string): number | null {
  if (!mem) return null;
  const trimmed = mem.trim();
  if (!trimmed) return null;
  const units: Record<string, number> = {
    Ki: 1 / 1024,
    Mi: 1,
    Gi: 1024,
    Ti: 1024 * 1024,
    K: 1000 / (1024 * 1024),
    M: (1000 * 1000) / (1024 * 1024),
    G: (1000 * 1000 * 1000) / (1024 * 1024),
  };
  for (const [suffix, multiplier] of Object.entries(units)) {
    if (trimmed.endsWith(suffix)) {
      const numStr = trimmed.slice(0, -suffix.length);
      if (!numStr) return null;
      const val = Number(numStr);
      return Number.isFinite(val) ? Math.round(val * multiplier * 10) / 10 : null;
    }
  }
  const bytes = Number(trimmed);
  return Number.isFinite(bytes)
    ? Math.round((bytes / (1024 * 1024)) * 10) / 10
    : null;
}

export function extractPodMetricMap(
  podMetrics: k8s.PodMetricsList | null,
): Map<string, { cpuMillicores: number | null; memoryMiB: number | null }> {
  const podMetricMap = new Map<
    string,
    { cpuMillicores: number | null; memoryMiB: number | null }
  >();

  if (!podMetrics?.items) {
    return podMetricMap;
  }

  for (const item of podMetrics.items) {
    let cpuTotal = 0;
    let memTotal = 0;
    let hasCpu = false;
    let hasMem = false;

    for (const c of item.containers ?? []) {
      const cpu = parseCpuToMillicores(c.usage?.cpu);
      const mem = parseMemoryToMiB(c.usage?.memory);
      if (cpu !== null) {
        cpuTotal += cpu;
        hasCpu = true;
      }
      if (mem !== null) {
        memTotal += mem;
        hasMem = true;
      }
    }

    podMetricMap.set(item.metadata.name, {
      cpuMillicores: hasCpu ? Math.round(cpuTotal * 100) / 100 : null,
      memoryMiB: hasMem ? Math.round(memTotal * 10) / 10 : null,
    });
  }

  return podMetricMap;
}

export function isK8sNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: number; statusCode?: number };
  return record.code === 404 || record.statusCode === 404;
}
