import path from 'path';
import MinioService from '../../submission-service/services/minio.service';

const ALLOWED_UPLOAD_BUCKETS = new Set(['datasets', 'answers']);
const ALLOWED_PROBLEM_LEVELS = new Set(['EASY', 'MEDIUM', 'HARD']);
const minioService = new MinioService();

export interface ValidatedProblemPayload {
  problemSlug: string;
  problemName: string;
  problemDesc: string;
  problemTags: string;
  problemLevel: 'EASY' | 'MEDIUM' | 'HARD';
}

export function validateProblemPayload(
  body: Record<string, unknown>,
): ValidatedProblemPayload | null {
  const problemSlug =
    typeof body.problemSlug === 'string' ? body.problemSlug.trim() : '';
  const problemName =
    typeof body.problemName === 'string' ? body.problemName.trim() : '';
  const problemDesc =
    typeof body.problemDesc === 'string' ? body.problemDesc : '';
  const problemTags =
    typeof body.problemTags === 'string' ? body.problemTags.trim() : '';
  const problemLevel =
    typeof body.problemLevel === 'string' ? body.problemLevel.trim() : '';

  if (
    !problemSlug ||
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(problemSlug) ||
    !problemName ||
    !problemDesc ||
    !ALLOWED_PROBLEM_LEVELS.has(problemLevel)
  ) {
    return null;
  }

  return {
    problemSlug,
    problemName,
    problemDesc,
    problemTags,
    problemLevel: problemLevel as 'EASY' | 'MEDIUM' | 'HARD',
  };
}

export async function uploadProblemFiles(
  problemSlug: string,
  files: Express.Multer.File[],
): Promise<number> {
  const validFiles = files.filter((item) =>
    ALLOWED_UPLOAD_BUCKETS.has(item.fieldname),
  );
  if (validFiles.length !== files.length) {
    throw new Error('Invalid upload bucket field name');
  }

  await Promise.all(
    validFiles.map((item) => {
      const safeName = path.basename(item.originalname);
      return minioService.insertObject(
        item.fieldname,
        `${problemSlug}/${safeName}`,
        item.buffer,
        item.size,
      );
    }),
  );

  return validFiles.length;
}
