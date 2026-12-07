import app from './app';
import { createLogger } from '../../packages/logger';

const logger = createLogger('problem-service');
const PORT = Number(process.env.PORT || 3001);

app.listen(PORT, () => {
  logger.info('problem-service started', { port: PORT });
});
