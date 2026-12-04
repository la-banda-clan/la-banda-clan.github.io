-- Reafirma que solo los miembros pueden publicar vídeos o subir/eliminar archivos.
-- Ejecutar en Supabase SQL Editor del proyecto ya conectado a la web.

drop policy if exists "members publish their own videos" on public.member_videos;
create policy "members publish their own videos" on public.member_videos for insert to authenticated
  with check (
    member_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'member'
    )
  );

drop policy if exists "members remove their own videos" on public.member_videos;
create policy "members remove their own videos" on public.member_videos for delete to authenticated
  using (
    member_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'member'
    )
  );

drop policy if exists "members upload into their own folder" on storage.objects;
create policy "members upload into their own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'video-clips'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'member'
    )
  );

drop policy if exists "members delete from their own folder" on storage.objects;
create policy "members delete from their own folder" on storage.objects for delete to authenticated
  using (
    bucket_id = 'video-clips'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'member'
    )
  );
