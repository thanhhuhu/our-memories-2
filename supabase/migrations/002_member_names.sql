-- 002 · Show who added each memory
-- Run once in Supabase → SQL Editor (safe to run again).

alter table public.members add column if not exists name text;

-- Each person can set their own display name (from the "Us" tab in the app).
drop policy if exists "members update own name" on public.members;
create policy "members update own name" on public.members
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant update (name) on public.members to authenticated;

-- Optional: set names right here instead of in the app (replace the emails):
-- update public.members m set name = 'Anh' from auth.users u where u.id = m.user_id and u.email = 'anh@example.com';
-- update public.members m set name = 'Em'  from auth.users u where u.id = m.user_id and u.email = 'em@example.com';
