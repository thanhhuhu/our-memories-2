/** The websites in CORS_ORIGINS. Read when needed: backend/.env is loaded after the imports. */
export const allowedOrigins = () =>
  (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
