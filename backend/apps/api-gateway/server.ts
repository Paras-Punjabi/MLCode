import httpServer from './http-server';
import { createLogger } from '../../packages/logger';

const logger = createLogger('api-gateway');
const PORT = Number(process.env.PORT || 8000);

httpServer.listen(PORT, () => {
  logger.info('api-gateway started', { port: PORT });
});
