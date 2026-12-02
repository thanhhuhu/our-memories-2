-- 004 · Daily diary (with photos, notes & hearts) + wish details (budget, savings, to-buy list, notes)
-- Run once in Supabase → SQL Editor (safe to run again). Needs 003_together.sql first.

-- Diary -------------------------------------------------------------------------
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null default current_date,
  body text not null default '',
  photos text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date) -- one entry per person per day
);
create index if not exists journal_entries_date_idx on public.journal_entries (date desc);

alter table public.journal_entries enable row level security;
drop policy if exists "members read diary" on public.journal_entries;
create policy "members read diary" on public.journal_entries
  for select to authenticated using (public.is_member());
drop policy if exists "members write own diary" on public.journal_entries;
create policy "members write own diary" on public.journal_entries
  for insert to authenticated with check (public.is_member() and user_id = auth.uid());
drop policy if exists "members edit own diary" on public.journal_entries;
create policy "members edit own diary" on public.journal_entries
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "members delete own diary" on public.journal_entries;
create policy "members delete own diary" on public.journal_entries
  for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.journal_entries to authenticated;

create table if not exists public.entry_comments (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.journal_entries (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table if not exists public.entry_reactions (
  entry_id uuid not null references public.journal_entries (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_id, user_id)
);

-- Wish details ----------------------------------------------------------------------
alter table public.bucket_items add column if not exists place text;
alter table public.bucket_items add column if not exists target_date date;
alter table public.bucket_items add column if not exists budget bigint check (budget is null or budget >= 0);
alter table public.bucket_items add column if not exists link text;
alter table public.bucket_items add column if not exists note text;

create table if not exists public.bucket_todos ( -- things to buy / prepare
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.bucket_items (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  price bigint check (price is null or price >= 0),
  done boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.bucket_savings ( -- money put aside, by whom
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.bucket_items (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount bigint not null check (amount <> 0),
  note text,
  created_at timestamptz not null default now()
);
create table if not exists public.bucket_comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.bucket_items (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- Same rules for all the small tables: members read; you add as yourself; you delete your own.
do $$
declare t text;
begin
  foreach t in array array['entry_comments', 'entry_reactions', 'bucket_savings', 'bucket_comments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "members read" on public.%I', t);
    execute format('create policy "members read" on public.%I for select to authenticated using (public.is_member())', t);
    execute format('drop policy if exists "members add own" on public.%I', t);
    execute format('create policy "members add own" on public.%I for insert to authenticated with check (public.is_member() and user_id = auth.uid())', t);
    execute format('drop policy if exists "members delete own" on public.%I', t);
    execute format('create policy "members delete own" on public.%I for delete to authenticated using (public.is_member() and user_id = auth.uid())', t);
    execute format('grant select, insert, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- The to-buy list is shared: either of you can tick or edit any line.
alter table public.bucket_todos enable row level security;
drop policy if exists "members manage todos" on public.bucket_todos;
create policy "members manage todos" on public.bucket_todos
  for all to authenticated using (public.is_member()) with check (public.is_member());
grant select, insert, update, delete on public.bucket_todos to authenticated;

-- Live sync ----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['journal_entries', 'entry_comments', 'entry_reactions', 'bucket_todos', 'bucket_savings', 'bucket_comments'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
