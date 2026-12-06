-- User accounts stay normal until an administrator approves membership.
create table if not exists public.membership_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text check (message is null or char_length(message) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create unique index if not exists membership_requests_one_pending_per_user
  on public.membership_requests (user_id) where status = 'pending';
create index if not exists membership_requests_pending_newest
  on public.membership_requests (created_at desc) where status = 'pending';

alter table public.membership_requests enable row level security;
revoke all on public.membership_requests from anon;
grant select, insert on public.membership_requests to authenticated;

drop policy if exists "users see their own membership requests" on public.membership_requests;
create policy "users see their own membership requests" on public.membership_requests
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "users request their own membership" on public.membership_requests;
create policy "users request their own membership" on public.membership_requests
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'user'
    )
  );

-- API requests cannot promote themselves or others. Review role changes in the
-- Supabase SQL Editor, whose database session runs as postgres.
create or replace function public.prevent_self_role_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role and session_user <> 'postgres' then
    raise exception 'Clan membership can only be changed by an administrator in SQL Editor';
  end if;
  return new;
end;
$$;
