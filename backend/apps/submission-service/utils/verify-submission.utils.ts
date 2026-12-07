import { MinioService } from '../../../packages/storage';
import { config } from '../../../packages/config';
import SubmissionService from '../services/submission.service';
import { createLogger } from '../../../packages/logger';
import { getZodSchema } from './schema-to-zod.utils';
import {
  buildCompositeKey,
  isValueWithinTolerance,
} from './comparison.utils';

const logger = createLogger('submission-pipeline');
const objectStore = new MinioService();
const submissionService = new SubmissionService();

export default class VerifySubmissionPipeline {
  private answerBucketName: string;
  private notebooksBucketName: string;
  private userId: string;
  private problemSlug: string;

  constructor(userId: string, problemSlug: string) {
    this.answerBucketName = config.ANSWERS_BUCKET_NAME;
    this.notebooksBucketName = config.NOTEBOOKS_BUCKET_NAME;
    this.userId = userId;
    this.problemSlug = problemSlug;
  }

  convertDataToMap(
    data: Record<string, unknown>[],
    variablesData: Record<string, string[]>,
  ) {
    const map = new Map<string, unknown[]>();
    for (const item of data) {
      const compositeKey = buildCompositeKey(item, variablesData['X']);
      const compositeValueArray = variablesData['Y'].map((y) => item[y]);
      map.set(compositeKey, compositeValueArray);
    }
    return map;
  }

  async compareUserSubmissionWithAnswer(
    answerData: Record<string, unknown>[],
    userSubmissionData: Record<string, unknown>[],
    variablesData: Record<string, string[]>,
    submissionId: string,
  ) {
    const answerMap = this.convertDataToMap(answerData, variablesData);
    const userSubmissionMap = this.convertDataToMap(
      userSubmissionData,
      variablesData,
    );

    let testCase = 1;
    for (const x of answerMap.keys()) {
      const answer = answerMap.get(x) as unknown[];
      const userSubmission = userSubmissionMap.get(x);

      const inputValues = JSON.parse(x) as unknown[];
      const inputJson = Object.fromEntries(
        variablesData['X'].map((item, idx) => [item, inputValues[idx]]),
      );

      if (!userSubmission) {
        await submissionService.updateSubmission({
          submissionId,
          status: 'ATTEMPTED',
          input: JSON.stringify(inputJson),
          output: JSON.stringify(
            Object.fromEntries(variablesData['Y'].map((item) => [item, null])),
          ),
          expected: JSON.stringify(
            Object.fromEntries(
              variablesData['Y'].map((item, idx) => [item, answer[idx]]),
            ),
          ),
          verdict: `Failed at Test Case - ${testCase}`,
        });

        return { success: false, message: `Test Case - ${testCase} Failed` };
      }

      let flag = true;
      for (let i = 0; i < answer.length; i++) {
        if (!isValueWithinTolerance(answer[i], userSubmission[i])) {
          flag = false;
          break;
        }
      }

      if (!flag) {
        await submissionService.updateSubmission({
          submissionId,
          status: 'ATTEMPTED',
          input: JSON.stringify(inputJson),
          output: JSON.stringify(
            Object.fromEntries(
              variablesData['Y'].map((item, idx) => [item, userSubmission[idx]]),
            ),
          ),
          expected: JSON.stringify(
            Object.fromEntries(
              variablesData['Y'].map((item, idx) => [item, answer[idx]]),
            ),
          ),
          verdict: `Failed at Test Case - ${testCase}`,
        });

        return {
          success: false,
          message: `Test Case - ${testCase} Failed`,
        };
      }
      testCase++;
    }

    await submissionService.updateSubmission({
      submissionId,
      status: 'ACCEPTED',
      input: '-',
      output: '-',
      expected: '-',
      verdict: `All Test Cases Passed`,
    });

    return {
      success: true,
      message: `All testcases passed`,
    };
  }

  async getSchema() {
    const schemaPath = `${this.problemSlug}/schema.json`;
    return await objectStore.getParsedJSONObject(
      this.answerBucketName,
      schemaPath,
    );
  }

  async getVariables() {
    const schemaPath = `${this.problemSlug}/variables.json`;
    return await objectStore.getParsedJSONObject(
      this.answerBucketName,
      schemaPath,
    );
  }

  async getUserSubmissionData(schema: Record<string, string>) {
    const submissionPath = `${this.userId}/${this.problemSlug}/submission.csv`;
    return await objectStore.getParsedCSVObject(
      this.notebooksBucketName,
      submissionPath,
      getZodSchema(schema),
    );
  }

  async getAnswerData(schema: Record<string, string>) {
    const answerCSVPath = `${this.problemSlug}/answer.csv`;
    return await objectStore.getParsedCSVObject(
      this.answerBucketName,
      answerCSVPath,
      getZodSchema(schema),
    );
  }

  async runPipeline() {
    const { submissionId } = await submissionService.addPendingSubmission(
      this.userId,
      this.problemSlug,
    );

    const {
      success: schemaSuccess,
      data: schemaData,
      message: schemaErrorMessage,
    } = await this.getSchema();

    if (!schemaSuccess || !schemaData) {
      logger.warn('Submission pipeline failed: schema parsing error', {
        submissionId,
        userId: this.userId,
        problemSlug: this.problemSlug,
        reason: schemaErrorMessage,
      });
      await submissionService.updateSubmission({
        submissionId: submissionId,
        status: 'FAILED',
        verdict: 'Schema Parsing Error',
      });
      return { success: false, message: schemaErrorMessage };
    }

    const {
      success: variablesSuccess,
      data: variablesData,
      message: variablesErrorMessage,
    } = await this.getVariables();

    const typedVariables = variablesData as Record<string, string[]> | null;
    if (
      !variablesSuccess ||
      !typedVariables ||
      !Array.isArray(typedVariables['X']) ||
      !Array.isArray(typedVariables['Y'])
    ) {
      logger.warn('Submission pipeline failed: variables parsing error', {
        submissionId,
        userId: this.userId,
        problemSlug: this.problemSlug,
        reason: variablesErrorMessage,
      });
      await submissionService.updateSubmission({
        submissionId: submissionId,
        status: 'FAILED',
        verdict: 'Variables Parsing Error',
      });
      return { success: false, message: variablesErrorMessage };
    }

    const {
      success: answerSuccess,
      data: answerData,
      message: answerErrorMessage,
    } = await this.getAnswerData(schemaData);

    if (!answerSuccess || !answerData) {
      logger.warn('Submission pipeline failed: answer parsing error', {
        submissionId,
        userId: this.userId,
        problemSlug: this.problemSlug,
        reason: answerErrorMessage,
      });
      await submissionService.updateSubmission({
        submissionId: submissionId,
        status: 'FAILED',
        verdict: 'Answer Parsing Error',
      });
      return { success: false, message: answerErrorMessage };
    }

    const {
      success: userSubmissionSuccess,
      data: userSubmissionData,
      message: userErrorMessage,
    } = await this.getUserSubmissionData(schemaData);

    if (!userSubmissionSuccess || !userSubmissionData) {
      logger.warn('Submission pipeline failed: user submission parsing error', {
        submissionId,
        userId: this.userId,
        problemSlug: this.problemSlug,
        reason: userErrorMessage,
      });
      await submissionService.updateSubmission({
        submissionId: submissionId,
        status: 'FAILED',
        verdict: userErrorMessage,
      });
      return { success: false, message: userErrorMessage };
    }

    return await this.compareUserSubmissionWithAnswer(
      answerData,
      userSubmissionData,
      typedVariables,
      submissionId,
    );
  }
}
