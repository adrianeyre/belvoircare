import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.js'],
    coverage: {
      provider: 'v8',
      include: ['assets/**/*.js'],
      reporter: ['text', 'lcov'],
      thresholds: { statements: 95, branches: 85, functions: 95, lines: 95 },
    },
  },
});
