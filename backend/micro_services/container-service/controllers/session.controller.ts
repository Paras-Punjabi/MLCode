import { Request, Response } from 'express';
import ContainerService from '../services/container.service';

const containerService = new ContainerService();

export async function getCurrentSession(req: Request, res: Response) {
  try {
    let { userId } = req.body;
    let data = await containerService.getSession(userId);
    res
      .status(200)
      .json({ success: true, data, message: 'User Current Session' });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Cannot Retrieve the current session',
      err,
    });
  }
}

export async function requestSession(req: Request, res: Response) {
  try {
    let { userId, problemSlug } = req.body;
    let data = await containerService.getSession(userId);
    if (data.length > 0) {
      return res
        .status(400)
        .json({ success: false, message: 'One Session is already running' });
    }
    const sessionDetails = {
      sessionId: crypto.randomUUID(),
      userId,
      problemSlug,
    };
    await containerService.startNotebookPod(
      sessionDetails.sessionId,
      userId,
      problemSlug
    );
    res.status(201).json({
      success: true,
      message: `Session Started for ${problemSlug}`,
      data: sessionDetails,
    });
  } catch (err) {
    res
      .status(500)
      .json({ success: false, message: 'Cannot request a session', err });
  }
}

export async function deleteSession(req: Request, res: Response) {
  try {
    let { userId, problemSlug } = req.body;
    let data = await containerService.getSession(userId);
    if (data.length == 0) {
      return res
        .status(404)
        .json({ success: false, message: 'Session does not exists' });
    }
    let sessionDetails = data.filter(
      (item) => item.problemSlug === problemSlug && item.userId === userId
    );
    if (sessionDetails.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: 'Session does not exists' });
    }
    await containerService.stopNotebookPod(sessionDetails[0].sessionId || '');
    res.status(202).json({
      success: true,
      message: `Session Stopped for ${problemSlug}`,
      data: sessionDetails,
    });
  } catch (err) {
    res
      .status(500)
      .json({ success: false, message: 'Cannot delete the session', err });
  }
}

export async function getPodStatus(req: Request, res: Response) {
  try {
    let { sessionId } = req.params;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    let isClosed = false;

    req.on('close', () => {
      isClosed = true;
      res.end();
    });

    while (!isClosed) {
      let data = await containerService.getNotebookPodStatus(sessionId);

      if (data == null) {
        res.write(
          `data: ${JSON.stringify({ success: false, message: 'Cannot find session' })}\n\n`
        );
        break;
      }

      res.write(
        `data: ${JSON.stringify({ success: true, message: 'Pod Status', data })}\n\n`
      );

      if (data.currentStatus === 'Running') {
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    res.end();
  } catch (err) {
    res
      .status(500)
      .json({ success: false, message: 'Cannot get Pod status', err });
  }
}
