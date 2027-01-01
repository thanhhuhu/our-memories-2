// Sets a new password, for when the email link is no option:  npm run user:password -- email@x.com newpassword
import { existsSync } from 'node:fs';
import { hash } from 'bcryptjs';
import pg from 'pg';

const [emailArg, password] = process.argv.slice(2);
const email = emailArg?.trim().toLowerCase();
if (!email || !password) {
  console.error('Usage: npm run user:password -- email@x.com newpassword');
  process.exit(1);
}
// The app asks for 8 characters; bcrypt ignores everything after 72 bytes.
if (password.length < 8 || Buffer.byteLength(password) > 72) {
  console.error('Use at least 8 characters (and at most 72 bytes).');
  process.exit(1);
}

if (existsSync('.env')) process.loadEnvFile('.env'); // on the server the container sets the variables
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  // The higher token version signs out every device.
  const { rowCount } = await client.query(
    'update users set password_hash = $2, token_version = token_version + 1 where email = $1',
    [email, await hash(password, 10)],
  );
  if (rowCount === 0) {
    console.error('No account has this email.');
    process.exitCode = 1;
  } else console.log('Password changed. Every device has to sign in again.');
} finally {
  await client.end();
}
