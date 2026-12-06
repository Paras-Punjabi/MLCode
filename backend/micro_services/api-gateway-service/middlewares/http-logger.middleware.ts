import { createHttpLogger } from '../../utils/http-logger.middleware';

const httpLoggerMiddleware = createHttpLogger('api-gateway-service');

export default httpLoggerMiddleware;
