import type {
  PublicProfileStats,
  SubmissionAnalyticsPayload,
  SubmissionRecord,
  UserSubmissionStatsRow,
} from '../../../packages/common';
import { requestInternalService } from './internal-http.client';

class SubmissionServiceClient {
  async getSubmissionAnalytics(): Promise<SubmissionAnalyticsPayload> {
    return await requestInternalService<SubmissionAnalyticsPayload>(
      'submission-service',
      '/internal/submissions/analytics',
    );
  }

  async getAllUserSubmissionStats(): Promise<UserSubmissionStatsRow[]> {
    return await requestInternalService<UserSubmissionStatsRow[]>(
      'submission-service',
      '/internal/submissions/users/stats',
    );
  }

  async getSubmissions(
    userId: string,
    problemSlug?: string,
  ): Promise<SubmissionRecord[]> {
    const query = problemSlug
      ? `?problemSlug=${encodeURIComponent(problemSlug)}`
      : '';
    return await requestInternalService<SubmissionRecord[]>(
      'submission-service',
      `/internal/submissions/users/${encodeURIComponent(userId)}${query}`,
    );
  }

  async getPublicProfileStats(userId: string): Promise<PublicProfileStats> {
    return await requestInternalService<PublicProfileStats>(
      'submission-service',
      `/internal/submissions/users/${encodeURIComponent(userId)}/public-stats`,
    );
  }
}

export default SubmissionServiceClient;
