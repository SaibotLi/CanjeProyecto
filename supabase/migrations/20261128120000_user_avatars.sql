begin;

-- Personal avatars are private, independent of business catalog images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('user-avatars', 'user-avatars', false, 2097152, array['image/webp']);

create policy avatar_self_read on storage.objects for select to authenticated
using (bucket_id = 'user-avatars' and name = (select auth.uid())::text || '/avatar.webp');
create policy avatar_self_insert on storage.objects for insert to authenticated
with check (bucket_id = 'user-avatars' and name = (select auth.uid())::text || '/avatar.webp');
create policy avatar_self_update on storage.objects for update to authenticated
using (bucket_id = 'user-avatars' and name = (select auth.uid())::text || '/avatar.webp')
with check (bucket_id = 'user-avatars' and name = (select auth.uid())::text || '/avatar.webp');
create policy avatar_self_delete on storage.objects for delete to authenticated
using (bucket_id = 'user-avatars' and name = (select auth.uid())::text || '/avatar.webp');

commit;
