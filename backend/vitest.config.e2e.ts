import { defineConfig } from 'vitest/config';

export default defineConfig({
  // tsconfigPaths is off: the frontend's tsconfig.json sits in the folder above.
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});
