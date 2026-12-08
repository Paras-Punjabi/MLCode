export type SubmissionStatus = 'ACCEPTED' | 'ATTEMPTED' | 'PENDING' | 'FAILED';

export interface SubmissionRecord {
  submissionId: string;
  userId: string;
  problemSlug: string;
  status: SubmissionStatus;
  input: string | null;
  output: string | null;
  expected: string | null;
  verdict: string | null;
  createdAt: string | Date;
}

export interface UserSubmissionStatsRow {
  userId: string;
  totalSubmissions: number;
  acceptedSubmissions: number;
  attemptedSubmissions: number;
  failedSubmissions: number;
  pendingSubmissions: number;
  attemptedProblems: number;
  solvedProblems: number;
  lastSubmissionAt: string | Date | null;
}

export interface PublicProfileStats {
  stats: {
    solvedProblemsCount: number;
    attemptedProblemsCount: number;
    totalProblemsCount: number;
    totalSubmissions: number;
    acceptedSubmissions: number;
    acceptanceRate: number;
  };
  difficultyStats: {
    EASY: { solved: number; total: number };
    MEDIUM: { solved: number; total: number };
    HARD: { solved: number; total: number };
  };
  solvedProblems: Array<{
    problemSlug: string;
    problemNumber: number | null;
    problemName: string;
    problemLevel: 'EASY' | 'MEDIUM' | 'HARD';
    solvedAt: string | Date;
  }>;
  recentSubmissions: Array<{
    submissionId: string;
    problemSlug: string;
    problemNumber: number | null;
    problemName: string;
    problemLevel: 'EASY' | 'MEDIUM' | 'HARD';
    status: SubmissionStatus;
    createdAt: string | Date;
  }>;
}

export interface SubmissionAnalyticsPayload {
  totalSubmissions: number;
  acceptedCount: number;
  acceptanceRate: number;
  byStatus: Array<{ status: SubmissionStatus; count: number }>;
  dailyTrend: Array<{
    date: string;
    label: string;
    total: number;
    accepted: number;
    failed: number;
  }>;
  topProblems: Array<{
    problemSlug: string;
    total: number;
    accepted: number;
    acceptanceRate: number;
  }>;
  recentSubmissions: Array<{
    submissionId: string;
    userId: string;
    problemSlug: string;
    status: SubmissionStatus;
    verdict: string | null;
    createdAt: string | Date;
  }>;
}
