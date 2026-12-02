-- 003 · Avatars, song links, comments & hearts, bucket list
-- Run once in Supabase → SQL Editor (safe to run again).
-- Needs schema.sql and 002_member_names.sql to have been run first.

-- Profile photos --------------------------------------------------------------
alter table public.members add column if not exists avatar_path text;
grant update (name, avatar_path) on public.members to authenticated;

-- Song link (YouTube / Spotify) on a memory ----------------------------------
alter table public.memories add column if not exists song_url text;

-- Comments ---------------------------------------------------------------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists comments_memory_idx on public.comments (memory_id, created_at);

alter table public.comments enable row level security;
drop policy if exists "members read comments" on public.comments;
create policy "members read comments" on public.comments
  for select to authenticated using (public.is_member());
drop policy if exists "members write own comments" on public.comments;
create policy "members write own comments" on public.comments
  for insert to authenticated with check (public.is_member() and user_id = auth.uid());
drop policy if exists "members delete own comments" on public.comments;
create policy "members delete own comments" on public.comments
  for delete to authenticated using (public.is_member() and user_id = auth.uid());
grant select, insert, delete on public.comments to authenticated;

-- Hearts (one per person per memory) ----------------------------------------------
create table if not exists public.reactions (
  memory_id uuid not null references public.memories (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (memory_id, user_id)
);

alter table public.reactions enable row level security;
drop policy if exists "members read reactions" on public.reactions;
create policy "members read reactions" on public.reactions
  for select to authenticated using (public.is_member());
drop policy if exists "members add own reaction" on public.reactions;
create policy "members add own reaction" on public.reactions
  for insert to authenticated with check (public.is_member() and user_id = auth.uid());
drop policy if exists "members remove own reaction" on public.reactions;
create policy "members remove own reaction" on public.reactions
  for delete to authenticated using (public.is_member() and user_id = auth.uid());
grant select, insert, delete on public.reactions to authenticated;

-- Bucket list ----------------------------------------------------------------------
create table if not exists public.bucket_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  done_at date,
  memory_id uuid references public.memories (id) on delete set null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.bucket_items enable row level security;
drop policy if exists "members manage bucket" on public.bucket_items;
create policy "members manage bucket" on public.bucket_items
  for all to authenticated using (public.is_member()) with check (public.is_member());
grant select, insert, update, delete on public.bucket_items to authenticated;

-- Live sync ------------------------------------------------------------------------
do $$ begin alter publication supabase_realtime add table public.comments; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.reactions; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.bucket_items; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.members; exception when duplicate_object then null; end $$;
