import { defineConfig } from 'vitest/config';
import { DB_TEST_ENV } from './src/shared/tests/helpers/dbTestEnv.js';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.db.test.ts'],
    globalSetup: ['src/shared/tests/helpers/dbGlobalSetup.ts'],
    // Set before any module loads, so a local .env cannot point these tests at a real project.
    env: DB_TEST_ENV,
    // The files share one database.
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 30000,
  },
});
