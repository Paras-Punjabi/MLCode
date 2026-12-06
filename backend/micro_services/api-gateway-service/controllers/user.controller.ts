import { Request, Response } from 'express';
import UserService from '../services/user.service';
import SubmissionService from '../../submission-service/services/submission.service';
import { createLogger, serializeError } from '../../configs/logger.config';

const logger = createLogger('user-controller');

const userService = new UserService();
const submissionService = new SubmissionService();

export async function getUserDetails(req: Request, res: Response) {
  try {
    const username = req.params.username;

    if (!username) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Username is Required',
      });
    }

    const user = await userService.getUserDetailsFromClerk(username);
    if (!user) {
      return res.status(404).json({
        success: false,
        data: null,
        message: `User ${username} not found`,
      });
    }

    const { id: clerkUserId, ...publicUser } = user;
    const activity = await submissionService
      .getPublicProfileStats(clerkUserId)
      .catch((err) => {
        logger.warn('Failed to fetch public submission stats for user', {
          username,
          error: serializeError(err),
        });
        return null;
      });

    res.status(200).json({
      success: true,
      data: {
        ...publicUser,
        ...(activity ?? {}),
      },
      message: `User Details of ${username}`,
    });
  } catch (err) {
    logger.error('Failed to fetch user details from Clerk', {
      username: req.params.username,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Internal Server Error from Clerk',
    });
  }
}
