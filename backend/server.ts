import http from 'http';
import apiGatewayServiceApp from './apps/api-gateway/http-server';
import problemServiceApp from './apps/problem-service/app';
import submissionServiceApp from './apps/submission-service/app';
import containerServiceApp from './apps/container-service/app';
import SubmissionServiceKafkaConsumer from './apps/submission-service/kafka/consumer';
import { config } from './packages/config';
import { createLogger, serializeError } from './packages/logger';

const logger = createLogger('bootstrap');

const serviceAppMapping = {
  'api-gateway-service': apiGatewayServiceApp,
  'problem-service': problemServiceApp,
  'submission-service': submissionServiceApp,
  'container-service': containerServiceApp,
  'consumer-service': new SubmissionServiceKafkaConsumer(),
};

const serviceMap = new Map(Object.entries(serviceAppMapping));
const services = (config.CURRENT_SERVICE || '').split(',').filter(Boolean);
const activeServers: http.Server[] = [];

for (let i = 0; i < services.length; i++) {
  const [service, port] = services[i].split(':');
  const app = serviceMap.get(service);

  if (!app) {
    logger.warn('Unknown service configured in CURRENT_SERVICE', {
      entry: services[i],
    });
    continue;
  }

  if (port) {
    const server = app.listen(Number(port), () => {
      logger.info('Service started', {
        serviceName: service,
        port: Number(port),
        developmentMode: config.DEVELOPMENT_MODE,
      });
    });
    if (server instanceof http.Server) {
      activeServers.push(server);
    }
  } else if (app instanceof SubmissionServiceKafkaConsumer) {
    app.listen().catch((err) => {
      logger.error('Failed to start Kafka consumer service', {
        serviceName: service,
        error: serializeError(err),
      });
    });
  }
}

function shutdown(signal: string) {
  logger.info('Shutdown signal received, closing servers', { signal });
  if (activeServers.length === 0) {
    process.exit(0);
  }
  let closed = 0;
  for (const server of activeServers) {
    server.close(() => {
      closed++;
      if (closed >= activeServers.length) {
        logger.info('All servers closed cleanly');
        process.exit(0);
      }
    });
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', {
    error: serializeError(reason),
  });
});
process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', {
    error: serializeError(err),
  });
});
