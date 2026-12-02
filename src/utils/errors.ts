/**
 * Turns any thrown value (Error, Supabase PostgrestError / StorageError, string…) into a readable message,
 * with a hint for the most common setup mistakes.
 */
export function errorMessage(e: unknown): string {
  let msg: string;
  if (e instanceof Error) msg = e.message;
  else if (typeof e === 'string') msg = e;
  else if (e && typeof e === 'object' && 'message' in e) {
    const err = e as { message?: unknown; details?: unknown; hint?: unknown };
    msg = [err.message, err.details, err.hint].filter((x) => typeof x === 'string' && x).join('\n');
  } else msg = String(e);

  const lower = msg.toLowerCase();
  if (/journal_entries|entry_comments|entry_reactions|bucket_todos|bucket_savings|bucket_comments|'(place|target_date|budget|link|note)' column/.test(lower)) {
    return `${msg}\n\nRun supabase/migrations/004_diary_wish_details.sql in Supabase → SQL Editor.`;
  }
  if (/song_url|avatar_path|'?public\.(comments|reactions|bucket_items)'?|relation "public\.(comments|reactions|bucket_items)"/.test(lower)) {
    return `${msg}\n\nRun supabase/migrations/003_together.sql in Supabase → SQL Editor.`;
  }
  if (lower.includes('row-level security') || lower.includes('row level security')) {
    return `${msg}\n\nYour account is not allowed yet. In Supabase → SQL Editor run:\ninsert into public.members (user_id) select id from auth.users on conflict do nothing;`;
  }
  if (lower.includes('could not find the table') || (lower.includes('relation') && lower.includes('does not exist'))) {
    return `${msg}\n\nThe database tables are missing. Run supabase/schema.sql in Supabase → SQL Editor.`;
  }
  if (lower.includes('column') && lower.includes('name') && lower.includes('does not exist')) {
    return `${msg}\n\nRun supabase/migrations/002_member_names.sql in Supabase → SQL Editor.`;
  }
  if (lower.includes('bucket not found')) {
    return `${msg}\n\nThe "photos" bucket is missing. Run supabase/schema.sql in Supabase → SQL Editor.`;
  }
  return msg || 'Unknown error';
}
