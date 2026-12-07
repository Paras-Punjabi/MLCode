export function parsePaginationQuery(query: Record<string, unknown>): {
  page: number;
  limit: number;
} {
  const rawPage =
    typeof query.page === 'string' ? Number.parseInt(query.page, 10) : 1;
  const rawLimit =
    typeof query.limit === 'string' ? Number.parseInt(query.limit, 10) : 50;

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, 100)
      : 50;

  return { page, limit };
}

export function isValidProblemSlugParam(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= 128
  );
}
