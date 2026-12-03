import { defineConfig } from 'vitest/config';

export default defineConfig({
  // tsconfigPaths is off: this backend lives inside the Expo repo, and Vite
  // would otherwise also read the frontend's tsconfig.json. No path aliases are used.
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
  },
});
