import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // These need a real database: npm run test:db
    exclude: ['src/**/*.db.test.ts', 'node_modules/**'],
    testTimeout: 10000,
    hookTimeout: 10000,
    pool: 'forks',
    isolate: true,
  },
});
