import http from 'http';
import httpProxy from 'http-proxy';
import { config } from '../../../packages/config';
import { createLogger, serializeError } from '../../../packages/logger';
import { getRequestContext } from '../../../packages/common';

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

function attachNotebookProxyHandlers(proxy: httpProxy): httpProxy {
  proxy.on('error', (err, req, res) => {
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

  proxy.on('open', (proxySocket) => {
    proxySocket.on('error', (err) => {
      logger.warn('Notebook proxy upstream socket error', {
        error: serializeError(err),
      });
      proxySocket.destroy();
    });
  });

  return proxy;
}

export interface NotebookHtmlRequest extends http.IncomingMessage {
  notebookPageTitle?: string;
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function injectNotebookTitle(html: string, pageTitle: string): string {
  const safeHtmlTitle = escapeHtmlText(pageTitle);
  const safeJsTitle = JSON.stringify(pageTitle).replace(/</g, '\\u003c');
  const titleTag = `<title>${safeHtmlTitle}</title>`;
  const syncScript = `<script>(function(){var t=${safeJsTitle};function s(){if(document.title!==t)document.title=t;}s();var o=new MutationObserver(s);if(document.head)o.observe(document.head,{subtree:true,childList:true,characterData:true});window.addEventListener('DOMContentLoaded',s);window.addEventListener('load',s);setTimeout(s,600);setTimeout(s,1500);setTimeout(s,3500);})();</script>`;

  let updated = /<title>[\s\S]*?<\/title>/i.test(html)
    ? html.replace(/<title>[\s\S]*?<\/title>/i, titleTag)
    : html.replace(/<head([^>]*)>/i, `<head$1>${titleTag}`);

  if (/<\/head>/i.test(updated)) {
    updated = updated.replace(/<\/head>/i, `${syncScript}</head>`);
  } else if (/<\/body>/i.test(updated)) {
    updated = updated.replace(/<\/body>/i, `${syncScript}</body>`);
  }

  return updated;
}

export const notebookProxyServer = attachNotebookProxyHandlers(
  httpProxy.createProxyServer({
    ws: true,
    changeOrigin: false,
  }),
);

export const notebookHtmlProxyServer = attachNotebookProxyHandlers(
  httpProxy.createProxyServer({
    ws: false,
    changeOrigin: false,
    selfHandleResponse: true,
  }),
);

notebookHtmlProxyServer.on('proxyRes', (proxyRes, req, res) => {
  const notebookTitle = (req as NotebookHtmlRequest).notebookPageTitle;
  const contentType = String(proxyRes.headers['content-type'] || '');
  const isHtml200 =
    proxyRes.statusCode === 200 &&
    contentType.toLowerCase().includes('text/html') &&
    Boolean(notebookTitle);

  if (!isHtml200 || !notebookTitle) {
    if (!res.headersSent) {
      res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
    }
    proxyRes.pipe(res);
    return;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const maxHtmlBytes = 2 * 1024 * 1024;
  let overflow = false;

  proxyRes.on('data', (chunk: Buffer) => {
    if (overflow) return;
    totalBytes += chunk.length;
    if (totalBytes > maxHtmlBytes) {
      overflow = true;
      return;
    }
    chunks.push(chunk);
  });

  proxyRes.on('end', () => {
    if (res.writableEnded) return;
    const headers: http.OutgoingHttpHeaders = { ...proxyRes.headers };
    delete headers['content-length'];

    const rawHtml = Buffer.concat(chunks).toString('utf8');
    const output = overflow
      ? rawHtml
      : injectNotebookTitle(rawHtml, notebookTitle);

    headers['content-length'] = Buffer.byteLength(output, 'utf8');
    if (!res.headersSent) {
      res.writeHead(200, headers);
    }
    res.end(output, 'utf8');
  });

  proxyRes.on('error', (err) => {
    logger.warn('Notebook HTML proxy response stream error', {
      path: req.url,
      error: serializeError(err),
    });
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, message: 'Upstream proxy error' }));
    } else if (!res.writableEnded) {
      res.end();
    }
  });
});
