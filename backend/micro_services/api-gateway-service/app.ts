import http from 'http';
import { createLogger, serializeError } from '../configs/logger.config';
import { requestContext } from '../utils/request-context';
import expressApp from './expressApp';
import {
  proxyNotebookHttpRequest,
  proxyNotebookWsUpgrade,
  resolveRequestId,
} from './utils/notebook-proxy.utils';

const logger = createLogger('api-gateway-server');
const server = http.createServer();

server.on('clientError', (err, socket) => {
  logger.warn('HTTP client socket error', { error: serializeError(err) });
  if (socket.writable) {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  }
  socket.destroy();
});

server.on(
  'request',
  async (req: http.IncomingMessage, res: http.ServerResponse) => {
    req.on('error', (err) => {
      logger.warn('Incoming request stream error', {
        path: req.url,
        error: serializeError(err),
      });
    });
    res.on('error', (err) => {
      logger.warn('Outgoing response stream error', {
        path: req.url,
        error: serializeError(err),
      });
    });

    if (req.url?.startsWith('/notebook')) {
      const requestId = resolveRequestId(req);
      res.setHeader('x-request-id', requestId);
      const startTime = process.hrtime.bigint();

      await requestContext.run({ requestId }, () =>
        proxyNotebookHttpRequest(req, res, startTime),
      );
    } else {
      expressApp(req, res);
    }
  },
);

server.on('upgrade', async (req, socket, head) => {
  socket.on('error', (err) => {
    logger.warn('WebSocket client socket error', {
      path: req.url,
      error: serializeError(err),
    });
    socket.destroy();
  });
  req.on('error', (err) => {
    logger.warn('WebSocket upgrade request error', {
      path: req.url,
      error: serializeError(err),
    });
    socket.destroy();
  });

  if (!req.url?.startsWith('/notebook')) {
    socket.destroy();
    return;
  }

  const requestId = resolveRequestId(req);
  await requestContext.run({ requestId }, () =>
    proxyNotebookWsUpgrade(req, socket, head),
  );
});

export default server;
