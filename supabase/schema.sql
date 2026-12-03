-- La Banda: perfiles, vídeos por miembro, enlaces sociales y chat.
-- Ejecutar en el SQL Editor del proyecto Supabase antes de publicar la web.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 32),
  role text not null default 'user' check (role in ('user', 'member')),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_display_name_ci on public.profiles (lower(display_name));

create or replace function public.prevent_self_role_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only the clan invitation service can change a profile role';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_role_guard on public.profiles;
create trigger profiles_role_guard before update on public.profiles
  for each row execute procedure public.prevent_self_role_change();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  chosen_name text;
begin
  chosen_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(new.email, '@', 1)
  );
  insert into public.profiles (id, display_name, role)
  values (new.id, left(chosen_name, 32), 'user');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create table if not exists public.member_links (
  member_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('Twitch', 'YouTube', 'TikTok')),
  url text not null check (url like 'https://%'),
  created_at timestamptz not null default now(),
  primary key (member_id, platform)
);

create table if not exists public.member_videos (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  external_url text check (external_url is null or external_url like 'https://%'),
  storage_path text,
  created_at timestamptz not null default now(),
  constraint member_videos_source_check check ((external_url is not null) or (storage_path is not null))
);
create index if not exists member_videos_newest on public.member_videos (created_at desc);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 180),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_newest on public.chat_messages (created_at desc);

create table if not exists public.chat_reactions (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table if not exists public.clan_followers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  followed_at timestamptz not null default now()
);

create table if not exists public.clan_invite_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.member_links enable row level security;
alter table public.member_videos enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reactions enable row level security;
alter table public.clan_followers enable row level security;
alter table public.clan_invite_attempts enable row level security;
revoke all on public.clan_invite_attempts from anon, authenticated;

drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public" on public.profiles for select using (true);
drop policy if exists "users update their own display name" on public.profiles;
create policy "users update their own display name" on public.profiles for update
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "member links are public" on public.member_links;
create policy "member links are public" on public.member_links for select using (true);
drop policy if exists "members manage their own links" on public.member_links;
create policy "members manage their own links" on public.member_links for all
  using (member_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'member'))
  with check (member_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'member'));

drop policy if exists "member videos are public" on public.member_videos;
create policy "member videos are public" on public.member_videos for select using (true);
drop policy if exists "members publish their own videos" on public.member_videos;
create policy "members publish their own videos" on public.member_videos for insert
  with check (member_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'member'));
drop policy if exists "members remove their own videos" on public.member_videos;
create policy "members remove their own videos" on public.member_videos for delete
  using (member_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'member'));

drop policy if exists "chat is visible" on public.chat_messages;
create policy "chat is visible" on public.chat_messages for select using (true);
drop policy if exists "signed in users write their own messages" on public.chat_messages;
create policy "signed in users write their own messages" on public.chat_messages for insert
  with check (user_id = (select auth.uid()));
drop policy if exists "authors delete their own messages" on public.chat_messages;
create policy "authors delete their own messages" on public.chat_messages for delete using (user_id = (select auth.uid()));

drop policy if exists "chat reactions are visible" on public.chat_reactions;
create policy "chat reactions are visible" on public.chat_reactions for select using (true);
drop policy if exists "users add their own reactions" on public.chat_reactions;
create policy "users add their own reactions" on public.chat_reactions for insert with check (user_id = (select auth.uid()));
drop policy if exists "users remove their own reactions" on public.chat_reactions;
create policy "users remove their own reactions" on public.chat_reactions for delete using (user_id = (select auth.uid()));

drop policy if exists "clan followers are public" on public.clan_followers;
create policy "clan followers are public" on public.clan_followers for select using (true);
drop policy if exists "users follow the clan" on public.clan_followers;
create policy "users follow the clan" on public.clan_followers for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "users unfollow the clan" on public.clan_followers;
create policy "users unfollow the clan" on public.clan_followers for delete to authenticated
  using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('video-clips', 'video-clips', true, 52428800, array['video/mp4', 'video/webm'])
on conflict (id) do update set public = true, file_size_limit = 52428800, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public can view clan videos" on storage.objects;
create policy "public can view clan videos" on storage.objects for select using (bucket_id = 'video-clips');
drop policy if exists "members upload into their own folder" on storage.objects;
create policy "members upload into their own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'video-clips'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'member')
  );
drop policy if exists "members delete from their own folder" on storage.objects;
create policy "members delete from their own folder" on storage.objects for delete to authenticated
  using (
    bucket_id = 'video-clips'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'member')
  );

do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.chat_reactions;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.member_videos;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.clan_followers;
exception when duplicate_object then null;
end $$;

-- Permisos de tabla para la web; RLS sigue aplicándose a cada consulta.
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.member_links, public.member_videos, public.chat_messages, public.chat_reactions, public.clan_followers to anon, authenticated;
grant update on public.profiles to authenticated;
grant insert, update, delete on public.member_links to authenticated;
grant insert, delete on public.member_videos to authenticated;
grant insert, delete on public.chat_messages to authenticated;
grant insert, delete on public.chat_reactions to authenticated;
grant insert, delete on public.clan_followers to authenticated;
