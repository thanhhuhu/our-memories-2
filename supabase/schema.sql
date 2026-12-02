-- Our Memories — Supabase schema
-- Run this whole file once in Supabase → SQL Editor → New query → Run.
-- Then run every file in supabase/migrations/ in number order (each is safe to re-run).

-- 1) Who is allowed in: only the two of you ---------------------------------
create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text, -- display name shown on memories ("Anh", "Em"…)
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.members where user_id = auth.uid());
$$;

drop policy if exists "members can see members" on public.members;
create policy "members can see members" on public.members
  for select to authenticated using (public.is_member());

drop policy if exists "members update own name" on public.members;
create policy "members update own name" on public.members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2) Chapters (time periods) -------------------------------------------------
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  start_date date not null,
  end_date date,
  tone text not null default 'rose',
  description text not null default '',
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint chapters_dates check (end_date is null or end_date >= start_date)
);

-- 3) Memories ----------------------------------------------------------------
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters (id) on delete cascade,
  title text not null,
  date date not null,
  location text not null default '',
  story text not null default '',
  tone text not null default 'rose',
  song text,
  photos text[] not null default '{}', -- paths inside the "photos" storage bucket
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists memories_chapter_idx on public.memories (chapter_id);
create index if not exists memories_date_idx on public.memories (date desc);

-- 4) Row Level Security: only members can read / write -----------------------
alter table public.chapters enable row level security;
alter table public.memories enable row level security;

drop policy if exists "members manage chapters" on public.chapters;
create policy "members manage chapters" on public.chapters
  for all to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists "members manage memories" on public.memories;
create policy "members manage memories" on public.memories
  for all to authenticated using (public.is_member()) with check (public.is_member());

-- 4b) Table privileges -------------------------------------------------------
-- Newer Supabase projects no longer grant these automatically.
-- RLS above still decides WHICH rows; these only allow the queries at all.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.chapters to authenticated;
grant select, insert, update, delete on public.memories to authenticated;
grant select on public.members to authenticated;
grant update (name) on public.members to authenticated;
grant execute on function public.is_member() to authenticated;

-- 5) Private bucket for photos -----------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "members read photos" on storage.objects;
create policy "members read photos" on storage.objects
  for select to authenticated using (bucket_id = 'photos' and public.is_member());

drop policy if exists "members upload photos" on storage.objects;
create policy "members upload photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'photos' and public.is_member());

drop policy if exists "members delete photos" on storage.objects;
create policy "members delete photos" on storage.objects
  for delete to authenticated using (bucket_id = 'photos' and public.is_member());

-- 6) Live sync between your two phones ----------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.chapters;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.memories;
exception when duplicate_object then null;
end $$;

-- 7) AFTER creating your two accounts (Authentication → Users → Add user),
--    run this line to let them in:
--
--    insert into public.members (user_id) select id from auth.users on conflict do nothing;
