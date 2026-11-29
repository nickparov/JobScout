import { pino } from 'pino';
import { loadEnvironment } from '../../config/environment.js';

const env = loadEnvironment();

export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
});
