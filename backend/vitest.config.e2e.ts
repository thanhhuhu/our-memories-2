import { defineConfig } from 'vitest/config';

export default defineConfig({
  // tsconfigPaths is off: the frontend's tsconfig.json sits in the folder above.
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Tests never reach real phones or mailboxes, whatever backend/.env says.
    env: { VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '', SMTP_HOST: '' },
  },
});
