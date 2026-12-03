import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit runs outside Nest, so load backend/.env ourselves.
if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');

if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL is missing. In the backend folder run:  Copy-Item .env.example .env   (PowerShell)  or  cp .env.example .env',
  );
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
