import app from './app';
import { createLogger } from '../../packages/logger';

const logger = createLogger('container-service');
const PORT = Number(process.env.PORT || 3003);

app.listen(PORT, () => {
  logger.info('container-service started', { port: PORT });
});
