import http from 'http';
import httpProxy from 'http-proxy';
import config from '../../configs/dotenv.config';
import { createLogger, serializeError } from '../../configs/logger.config';
import { getRequestContext } from '../../utils/request-context';

const { SERVICES } = config;
const logger = createLogger('api-gateway-proxy');

function configureProxyLogging(
  proxyServer: httpProxy,
  targetService: string,
): httpProxy {
  proxyServer.on('proxyReq', (proxyReq, req) => {
    const ctx = getRequestContext();
    const requestId =
      ctx?.requestId ||
      (typeof req.headers['x-request-id'] === 'string'
        ? req.headers['x-request-id']
        : undefined);
    if (requestId) {
      proxyReq.setHeader('x-request-id', requestId);
    }
    if (ctx?.userId) {
      proxyReq.setHeader('x-user-id', ctx.userId);
    } else {
      proxyReq.removeHeader('x-user-id');
    }
    if (ctx?.userRole) {
      proxyReq.setHeader('x-user-role', ctx.userRole);
    } else {
      proxyReq.removeHeader('x-user-role');
    }
  });

  proxyServer.on('error', (err, req, res) => {
    logger.error(`Proxy error forwarding to ${targetService}`, {
      targetService,
      method: req.method,
      path: req.url,
      error: serializeError(err),
    });

    if (res instanceof http.ServerResponse && !res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: false,
          message: `Upstream ${targetService} is unavailable`,
        }),
      );
    }
  });

  return proxyServer;
}

export const problemServiceProxyServer = configureProxyLogging(
  httpProxy.createProxyServer({
    ws: true,
    target: SERVICES['problem-service'],
    changeOrigin: true,
  }),
  'problem-service',
);

export const submissionServiceProxyServer = configureProxyLogging(
  httpProxy.createProxyServer({
    ws: true,
    target: SERVICES['submission-service'],
    changeOrigin: true,
  }),
  'submission-service',
);

export const containerServiceProxyServer = configureProxyLogging(
  httpProxy.createProxyServer({
    ws: true,
    target: SERVICES['container-service'],
    changeOrigin: true,
  }),
  'container-service',
);

export const notebookProxyServer = httpProxy.createProxyServer({
  ws: true,
  changeOrigin: false,
});

notebookProxyServer.on('error', (err, req, res) => {
  logger.error('Notebook proxy server error', {
    method: req?.method,
    path: req?.url,
    error: serializeError(err),
  });
  if (res instanceof http.ServerResponse && !res.headersSent) {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        success: false,
        statusCode: 503,
        message: 'Session Not Reachable',
      }),
    );
  } else if (res && 'destroy' in res && typeof res.destroy === 'function') {
    res.destroy();
  }
});

notebookProxyServer.on('open', (proxySocket) => {
  proxySocket.on('error', (err) => {
    logger.warn('Notebook proxy upstream socket error', {
      error: serializeError(err),
    });
    proxySocket.destroy();
  });
});
