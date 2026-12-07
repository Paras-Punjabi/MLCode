import path from 'path';
import { config } from '../config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: path.resolve(__dirname, 'schema.ts'),
  out: path.resolve(__dirname, 'migrations'),
  dialect: 'postgresql',
  casing: 'snake_case',
  dbCredentials: {
    url: config.POSTGRES_URI as string,
  },
  verbose: true,
  strict: true,
});
