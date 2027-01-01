// Creates an account:  npm run user:create -- email@x.com password "Name"
import { hash } from 'bcryptjs';
import pg from 'pg';

const [emailArg, password, name] = process.argv.slice(2);
const email = emailArg?.trim().toLowerCase();
if (!email || !password) {
  console.error('Usage: npm run user:create -- email@x.com password "Name"');
  process.exit(1);
}
// bcrypt ignores everything after 72 bytes.
if (Buffer.byteLength(password) > 72) {
  console.error('The password is too long (72 bytes at most).');
  process.exit(1);
}

process.loadEnvFile('.env');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(
    'insert into users (email, password_hash, name) values ($1, $2, $3)',
    [email, await hash(password, 10), name ?? null],
  );
  console.log(email);
} catch (error) {
  if (error.code !== '23505') throw error;
  console.error('This email already has an account.');
  process.exitCode = 1;
} finally {
  await client.end();
}
