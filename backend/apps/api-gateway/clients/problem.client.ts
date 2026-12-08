import type {
  ProblemLevelCount,
  ProblemMutationResponse,
} from '../../../packages/common';
import { requestInternalService } from './internal-http.client';

function buildProblemFormData(
  fields: Record<string, unknown>,
  files: Express.Multer.File[],
): FormData {
  const formData = new FormData();
  const fieldNames = [
    'problemSlug',
    'problemName',
    'problemDesc',
    'problemTags',
    'problemLevel',
  ] as const;

  for (const key of fieldNames) {
    const val = fields[key];
    if (typeof val === 'string') {
      formData.append(key, val);
    }
  }

  for (const file of files) {
    const blob = new Blob([Uint8Array.from(file.buffer)], {
      type: file.mimetype || 'application/octet-stream',
    });
    formData.append(file.fieldname, blob, file.originalname);
  }

  return formData;
}

class ProblemServiceClient {
  async insertProblemWithFiles(
    fields: Record<string, unknown>,
    files: Express.Multer.File[],
  ): Promise<ProblemMutationResponse> {
    const formData = buildProblemFormData(fields, files);
    return await requestInternalService<ProblemMutationResponse>(
      'problem-service',
      '/internal/problems',
      {
        method: 'POST',
        body: formData,
        timeoutMs: 30000,
      },
    );
  }

  async updateProblemWithFiles(
    fields: Record<string, unknown>,
    files: Express.Multer.File[],
  ): Promise<ProblemMutationResponse> {
    const formData = buildProblemFormData(fields, files);
    return await requestInternalService<ProblemMutationResponse>(
      'problem-service',
      '/internal/problems',
      {
        method: 'PUT',
        body: formData,
        timeoutMs: 30000,
      },
    );
  }

  async getProblemsCountByLevel(): Promise<ProblemLevelCount[]> {
    return await requestInternalService<ProblemLevelCount[]>(
      'problem-service',
      '/internal/problems/analytics/counts',
    );
  }
}

export default ProblemServiceClient;
