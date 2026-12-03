import { defineConfig } from 'drizzle-kit';

// drizzle-kit runs outside Nest; it reads DATABASE_URL from .env in this folder.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
