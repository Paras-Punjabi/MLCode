export type ProblemLevel = 'EASY' | 'MEDIUM' | 'HARD';

export interface ProblemRecord {
  problemSlug: string;
  problemNumber: number | null;
  problemName: string;
  problemDesc: string;
  problemTags: string | null;
  problemLevel: ProblemLevel;
}

export interface ProblemLevelCount {
  count: number;
  problemLevel: string;
}

export interface ProblemMutationResponse {
  problem: ProblemRecord[];
  uploadedFilesCount: number;
}
