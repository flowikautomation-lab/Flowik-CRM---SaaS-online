alter publication supabase_realtime add table public.messages, public.contacts, public.appointments, public.whatsapp_sessions;
alter table public.contacts replica identity full;
alter table public.whatsapp_sessions replica identity full;

insert into storage.buckets (id, name, public) values ('product-images','product-images', true)
  on conflict (id) do nothing;

create policy product_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy product_images_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy product_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_member(((storage.foldername(name))[1])::uuid));
