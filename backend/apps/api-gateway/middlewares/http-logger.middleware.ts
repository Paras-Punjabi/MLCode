import { createHttpLogger } from '../../../packages/logger';

const httpLoggerMiddleware = createHttpLogger('api-gateway-service');

export default httpLoggerMiddleware;
