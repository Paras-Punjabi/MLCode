import { and, desc, eq } from 'drizzle-orm';
import { db, submissionsTable } from '../../../packages/database';

/**
 * Queries submissions for a user ordered newest-first, optionally filtered by problemSlug.
 */
export async function fetchUserSubmissions(
  userId: string,
  problemSlug?: string,
) {
  if (problemSlug) {
    return db
      .select()
      .from(submissionsTable)
      .where(
        and(
          eq(submissionsTable.userId, userId),
          eq(submissionsTable.problemSlug, problemSlug),
        ),
      )
      .orderBy(desc(submissionsTable.createdAt));
  }

  return db
    .select()
    .from(submissionsTable)
    .where(eq(submissionsTable.userId, userId))
    .orderBy(desc(submissionsTable.createdAt));
}
