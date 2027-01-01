// Creates or updates the tables from drizzle/. Same result as `npm run db:migrate`, without
// drizzle-kit, so it also runs on the server (the container runs it before every start).
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

export async function migrateDatabase(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 1 });
  try {
    await migrate(drizzle({ client: pool }), {
      migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)),
    });
  } finally {
    await pool.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
  await migrateDatabase(process.env.DATABASE_URL);
  console.log('The tables are up to date.');
}
