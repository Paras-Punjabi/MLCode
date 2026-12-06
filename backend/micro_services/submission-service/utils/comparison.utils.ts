export function buildCompositeKey(
  row: Record<string, unknown>,
  featureColumns: string[],
): string {
  return JSON.stringify(featureColumns.map((col) => row[col]));
}

export function isValueWithinTolerance(
  expected: unknown,
  actual: unknown,
): boolean {
  if (typeof expected === 'string' || expected instanceof String) {
    return String(expected) === String(actual);
  }

  if (typeof expected === 'number' || expected instanceof Number) {
    const expNum = Number(expected);
    const actNum = Number(actual);
    if (!Number.isFinite(expNum) || !Number.isFinite(actNum)) {
      return false;
    }
    if (expNum === 0) {
      return Math.abs(actNum) <= 1e-4;
    }
    const deviationPct =
      (Math.abs(expNum - actNum) / Math.abs(expNum)) * 100;
    return deviationPct <= 5;
  }

  return expected === actual;
}
