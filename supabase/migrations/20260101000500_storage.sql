-- Three PRIVATE buckets. The API streams files after checking permission, so an unreviewed photo has no public URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',           'avatars',           false, 2097152, array['image/webp', 'image/jpeg']),
  ('experience-images', 'experience-images', false, 5242880, array['image/webp', 'image/jpeg']),
  ('reef-reports',      'reef-reports',      false, 5242880, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function private.is_live_photo(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.experience_images i join public.experiences e on e.id = i.experience_id
                 where i.storage_path = p and i.status = 'approved' and e.status = 'published');
$$;
revoke all on function private.is_live_photo(text) from public;
grant execute on function private.is_live_photo(text) to anon, authenticated;

-- Every upload lives under a folder named after its owner's user id.
create policy lte_upload on storage.objects for insert to authenticated with check (
  bucket_id in ('avatars', 'experience-images', 'reef-reports')
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.is_active())
  and (bucket_id <> 'experience-images' or (select private.my_provider_id()) is not null));
create policy lte_read_own on storage.objects for select to authenticated using (
  bucket_id in ('avatars', 'experience-images', 'reef-reports')
  and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));
create policy lte_read_live on storage.objects for select to anon, authenticated using (
  bucket_id = 'experience-images' and private.is_live_photo(name));
create policy lte_delete_own on storage.objects for delete to authenticated using (
  bucket_id in ('avatars', 'experience-images') and (storage.foldername(name))[1] = (select auth.uid())::text);
