// Copies everything from Supabase into an EMPTY database of our own. Supabase is only read.
//
//   node scripts/import-supabase.mjs --database memories_thu --uploads ../../anh-thu
//
//   --database NAME   another database on the server in DATABASE_URL; created when missing
//   --uploads FOLDER  where the photos go (default: UPLOADS_DIR, or uploads)
//   --no-photos       only the database
//   --with-push       also copy the phones that get notifications. Only for the real move:
//                     a test server with these would be able to send to your real phones.
//
// Needs backend/.env.supabase.local (or the same variables in the environment):
//   SUPABASE_DB_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// It can be run again after a broken photo download: finished photos are skipped.
import { existsSync } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import pg from 'pg';
import sharp from 'sharp';
import { migrateDatabase } from './migrate.mjs';

const { values: options } = parseArgs({
  options: {
    database: { type: 'string' },
    uploads: { type: 'string' },
    'no-photos': { type: 'boolean', default: false },
    'with-push': { type: 'boolean', default: false },
  },
});

for (const file of ['.env.supabase.local', '.env']) if (existsSync(file)) process.loadEnvFile(file);
const need = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing (see the top of scripts/import-supabase.mjs)`);
  return value;
};

// Parents before children. `users` comes from two tables, so it is not in this list.
const TABLES = [
  'chapters',
  'memories',
  'comments',
  'reactions',
  'journal_entries',
  'entry_comments',
  'entry_reactions',
  'bucket_items',
  'bucket_todos',
  'bucket_savings',
  'bucket_comments',
  'snaps',
  ...(options['with-push'] ? ['push_subscriptions'] : []),
];
const USERS = `select u.id, lower(u.email) as email, u.encrypted_password as password_hash,
  m.name, m.avatar_path, 0 as token_version, u.created_at
  from auth.users u join public.members m on m.user_id = u.id`;

// ---------- Database ----------
const target = new URL(need('DATABASE_URL'));
if (options.database) {
  if (!/^[a-z][a-z0-9_]*$/.test(options.database)) throw new Error('--database: use only a-z, 0-9 and _');
  const admin = new pg.Client({ connectionString: target.href });
  await admin.connect();
  const { rowCount } = await admin.query('select 1 from pg_database where datname = $1', [options.database]);
  if (!rowCount) await admin.query(`create database ${options.database}`);
  await admin.end();
  target.pathname = `/${options.database}`;
}
if (/\.supabase\.(co|com)$/i.test(target.hostname)) throw new Error('DATABASE_URL points to Supabase: it must be our own database');
await migrateDatabase(target.href);

const sourceUrl = new URL(need('SUPABASE_DB_URL'));
sourceUrl.searchParams.delete('sslmode'); // set below
const local = ['localhost', '127.0.0.1'].includes(sourceUrl.hostname);
const from = new pg.Client({
  connectionString: sourceUrl.href,
  // Encrypted. Supabase signs its certificate itself, so Node can't check it against a public list.
  ssl: local ? false : { rejectUnauthorized: false },
});
const to = new pg.Client({ connectionString: target.href });
await from.connect();
await to.connect();

/** Every table as JSON text: dates, big numbers and arrays arrive exactly as they were. */
const read = async (sql) =>
  (await from.query(`select coalesce(json_agg(t), '[]')::text as rows, count(*)::int as count from (${sql}) t`)).rows[0];
const count = async (table) => (await to.query(`select count(*)::int as n from ${table}`)).rows[0].n;

let photoPaths;
try {
  // One moment in time for all tables, and no way to change anything.
  await from.query('begin transaction isolation level repeatable read read only');
  // Fail instead of silently skipping rows when this login may not see everything.
  await from.query('set local row_security = off');
  await to.query('begin');

  const alreadyThere = await count('users');
  if (alreadyThere) {
    console.log(`The database "${target.pathname.slice(1)}" already has ${alreadyThere} accounts: it is left as it is.`);
  } else {
    console.log('Table                 Supabase     Ours');
    for (const table of ['users', ...TABLES]) {
      const source = await read(table === 'users' ? USERS : `select * from public.${table}`);
      // Only the columns both sides know; one that only Supabase has must not disappear silently.
      const { rows: ours } = await to.query(
        `select column_name as name from information_schema.columns where table_schema = 'public' and table_name = $1`,
        [table],
      );
      const known = new Set(ours.map((c) => c.name));
      const columns = source.count ? Object.keys(JSON.parse(source.rows)[0]) : [];
      const unknown = columns.filter((c) => !known.has(c));
      if (unknown.length) throw new Error(`${table}: our table has no column ${unknown.join(', ')}`);
      if (source.count) {
        const list = columns.map((c) => `"${c}"`).join(', ');
        await to.query(
          `insert into public.${table} (${list}) select ${list} from json_populate_recordset(null::public.${table}, $1::json)`,
          [source.rows],
        );
      }
      const copied = await count(table);
      console.log(table.padEnd(20), String(source.count).padStart(9), String(copied).padStart(8));
      if (copied !== source.count) throw new Error(`${table}: the numbers differ`);
    }
    const outsiders = await read('select id from auth.users where id not in (select user_id from public.members)');
    if (outsiders.count) console.log(`${outsiders.count} Supabase account(s) without a place in "members" were not copied.`);
  }

  ({ rows: photoPaths } = await to.query(`
    select distinct path from (
      select unnest(photos) as path from memories
      union all select unnest(photos) from journal_entries
      union all select photo_path from snaps
      union all select avatar_path from users
    ) p where path is not null and path !~ '^(https?|data|blob|file):'`));
  photoPaths = photoPaths.map((row) => row.path);
  await to.query('commit'); // all or nothing
} catch (error) {
  await to.query('rollback').catch(() => {});
  throw error;
} finally {
  await from.end();
  await to.end();
}
if (options['no-photos']) process.exit();

// ---------- Photos ----------
const BUCKET = 'photos';
const root = resolve(options.uploads ?? (process.env.UPLOADS_DIR || 'uploads'));
const base = new URL(need('SUPABASE_URL')).origin;
// Supabase calls the new keys "secret key", so that name works too.
const key = need(process.env.SUPABASE_SECRET_KEY?.trim() ? 'SUPABASE_SECRET_KEY' : 'SUPABASE_SERVICE_ROLE_KEY');
// New keys (sb_secret_…) go only in `apikey`; the older JWT keys also in Authorization.
const headers = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
// The same rule as src/photos/photo-path.ts: the API can't serve anything else.
const SERVABLE = /^(?:[A-Za-z0-9_-]+\/)+[A-Za-z0-9_-]+\.(?:jpe?g|png|webp|gif)$/i;

async function listFolder(prefix) {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`${base}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
    });
    if (!res.ok) throw new Error(`Listing the photos failed: HTTP ${res.status}`);
    const page = await res.json();
    for (const item of page) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...(await listFolder(path)));
      else if (!/\.thumb\.jpg$/i.test(path)) files.push(path); // thumbnails are made again below
    }
    if (page.length < 1000) return files;
  }
}

const exists = (file) => stat(file).then((s) => s.size > 0, () => false);
/** Written under another name first, so a broken download never looks finished. */
async function save(file, data) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.part`, data);
  await rename(`${file}.part`, file);
}

const stored = await listFolder('');
const problems = [];
let downloaded = 0;
let done = 0;
async function copyPhoto(path) {
  const file = join(root, path);
  if (!SERVABLE.test(path) || !file.startsWith(root + sep)) return problems.push(`${path}: a name the API can't serve`);
  if (!(await exists(file))) {
    const res = await fetch(`${base}/storage/v1/object/authenticated/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await save(file, Buffer.from(await res.arrayBuffer()));
    downloaded += 1;
  }
  const thumb = file.replace(/\.[a-z0-9]+$/i, '.thumb.jpg');
  if (!/\.gif$/i.test(path) && !(await exists(thumb))) {
    await save(
      thumb,
      await sharp(file)
        .rotate()
        .resize({ width: 400, height: 400, fit: 'outside', withoutEnlargement: true })
        .flatten({ background: '#fff' })
        .jpeg({ quality: 70 })
        .toBuffer(),
    );
  }
}
const queue = [...stored];
await Promise.all(
  Array.from({ length: 5 }, async () => {
    for (let path = queue.shift(); path; path = queue.shift()) {
      await copyPhoto(path).catch((error) => problems.push(`${path}: ${error.message}`));
      if (++done % 50 === 0) console.log(`  ${done}/${stored.length} photos`);
    }
  }),
);
for (const path of photoPaths) if (!stored.includes(path)) problems.push(`${path}: used in the app but not in Supabase Storage`);

console.log(`Photos: ${stored.length} in Supabase, ${downloaded} downloaded now, in ${root}`);
if (problems.length) {
  console.error(`${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exitCode = 1;
} else console.log('Everything is copied.');
