import app from './app';
import { createLogger } from '../../packages/logger';

const logger = createLogger('submission-service');
const PORT = Number(process.env.PORT || 3002);

app.listen(PORT, () => {
  logger.info('submission-service started', { port: PORT });
});
