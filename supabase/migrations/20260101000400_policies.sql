-- Row Level Security and explicit grants.
-- Model: visitors read published content; a user touches only their own rows; a provider only their own listings.
-- Sensitive writes have NO direct grant at all and go through the checked functions in 000300.

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Policies and generated columns run as the caller, who therefore needs these few helpers and nothing else in "private".
grant usage on schema private to anon, authenticated;
grant execute on function private.normalize_text(text), private.is_admin(), private.is_active(), private.my_provider_id(),
  private.owns_experience(uuid), private.is_published(uuid) to anon, authenticated;

------------------------------------------------------------------ profiles
grant select on public.profiles to authenticated;
grant update (full_name, avatar_path, locale) on public.profiles to authenticated;  -- role and is_suspended are not updatable
create policy profiles_read   on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select private.is_active()))
  with check (id = (select auth.uid()) and (avatar_path is null or avatar_path like (select auth.uid())::text || '/%'));

------------------------------------------------------------------ catalogue
grant select on public.categories, public.currency_rates, public.site_settings to anon, authenticated;
create policy categories_read on public.categories     for select to anon, authenticated using (true);
create policy rates_read      on public.currency_rates for select to anon, authenticated using (true);
create policy settings_read   on public.site_settings  for select to anon, authenticated using (true);

-- Phone, licence and review note are column-restricted; owners and admins read them through provider_private().
grant select (id, business_name, description, status, is_demo, created_at) on public.providers to anon, authenticated;
grant update (business_name, description, contact_phone) on public.providers to authenticated;
create policy providers_read on public.providers for select to anon, authenticated
  using (status = 'approved' or owner_id = (select auth.uid()) or (select private.is_admin()));
create policy providers_update on public.providers for update to authenticated
  using (id = (select private.my_provider_id())) with check (id = (select private.my_provider_id()));

create function public.provider_private(p_status text default null) returns setof public.providers
language sql stable security definer set search_path = '' as $$
  select * from public.providers
  where (private.is_admin() and p_status is not null and (p_status = 'all' or status::text = p_status))
     or (p_status is null and owner_id = (select auth.uid()))
  order by created_at desc limit 200;
$$;

grant select on public.experiences to anon, authenticated;
grant insert (slug, provider_id, category_id, activity, title_ar, title_en, summary_ar, summary_en, description_ar, description_en,
  price_jod, duration_min, location_ar, location_en, lat, lng, min_people, max_people, min_age, is_marine, needs_certificate,
  safety_ar, safety_en, terms_ar, terms_en, reef_practices, instant_confirm) on public.experiences to authenticated;
grant update (category_id, activity, title_ar, title_en, summary_ar, summary_en, description_ar, description_en,
  price_jod, duration_min, location_ar, location_en, lat, lng, min_people, max_people, min_age, is_marine, needs_certificate,
  safety_ar, safety_en, terms_ar, terms_en, reef_practices, instant_confirm) on public.experiences to authenticated;
create policy experiences_public on public.experiences for select to anon, authenticated using (status = 'published');
create policy experiences_own    on public.experiences for select to authenticated
  using (provider_id = (select private.my_provider_id()) or (select private.is_admin()));
create policy experiences_insert on public.experiences for insert to authenticated with check (provider_id = (select private.my_provider_id()));
create policy experiences_update on public.experiences for update to authenticated
  using (provider_id = (select private.my_provider_id())) with check (provider_id = (select private.my_provider_id()));

grant select on public.experience_images to anon, authenticated;
grant insert (experience_id, storage_path, alt_ar, alt_en, sort) on public.experience_images to authenticated;
grant delete on public.experience_images to authenticated;
create policy images_public on public.experience_images for select to anon, authenticated
  using (status = 'approved' and private.is_published(experience_id));
create policy images_own    on public.experience_images for select to authenticated
  using (private.owns_experience(experience_id) or (select private.is_admin()));
create policy images_insert on public.experience_images for insert to authenticated
  with check (private.owns_experience(experience_id) and storage_path like (select auth.uid())::text || '/%');
create policy images_delete on public.experience_images for delete to authenticated using (private.owns_experience(experience_id));

grant select on public.availability to anon, authenticated;
grant insert (experience_id, starts_at, capacity) on public.availability to authenticated;
create policy availability_public on public.availability for select to anon, authenticated
  using (status = 'open' and starts_at > now() and private.is_published(experience_id));
create policy availability_own    on public.availability for select to authenticated
  using (private.owns_experience(experience_id) or (select private.is_admin()));
create policy availability_insert on public.availability for insert to authenticated
  with check (private.owns_experience(experience_id) and starts_at > now());

------------------------------------------------------------------ bookings and payments: read-only to clients
grant select on public.bookings, public.payments to authenticated;
create policy bookings_read on public.bookings for select to authenticated
  using (user_id = (select auth.uid()) or provider_id = (select private.my_provider_id()) or (select private.is_admin()));
-- Inherits the visibility of the parent booking.
create policy payments_read on public.payments for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));

------------------------------------------------------------------ reviews, favourites, notifications
grant select (id, experience_id, author_name, rating, reef_rating, comment, status, is_demo, created_at) on public.reviews to anon;
grant select on public.reviews to authenticated;
grant delete on public.reviews to authenticated;
create policy reviews_public on public.reviews for select to anon using (status = 'approved' and private.is_published(experience_id));
create policy reviews_read   on public.reviews for select to authenticated
  using ((status = 'approved' and private.is_published(experience_id)) or user_id = (select auth.uid()) or (select private.is_admin()));
create policy reviews_delete on public.reviews for delete to authenticated using (user_id = (select auth.uid()));

grant select, delete on public.favorites to authenticated;
grant insert (user_id, experience_id) on public.favorites to authenticated;
create policy favorites_read   on public.favorites for select to authenticated using (user_id = (select auth.uid()));
create policy favorites_delete on public.favorites for delete to authenticated using (user_id = (select auth.uid()));
create policy favorites_insert on public.favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_published(experience_id));

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_read   on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------ reef protection
grant select on public.environmental_activities to anon, authenticated;
create policy activities_read on public.environmental_activities for select to anon, authenticated using (is_open or (select private.is_admin()));
grant select on public.environmental_participants to authenticated;
create policy participants_read on public.environmental_participants for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

grant select on public.reef_pledges to authenticated;
grant insert (user_id) on public.reef_pledges to authenticated;
create policy pledges_read   on public.reef_pledges for select to authenticated using (user_id = (select auth.uid()));
create policy pledges_insert on public.reef_pledges for insert to authenticated with check (user_id = (select auth.uid()));

grant select on public.reef_reports to authenticated;
grant insert (user_id, type, description, place, seen_on, depth_m, photo_path) on public.reef_reports to authenticated;
create policy reef_reports_read   on public.reef_reports for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy reef_reports_insert on public.reef_reports for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_active()) and seen_on <= current_date + 1
    and (photo_path is null or photo_path like (select auth.uid())::text || '/%'));

grant select on public.content_reports to authenticated;
grant insert (user_id, target_type, target_id, reason, details) on public.content_reports to authenticated;
create policy content_reports_read   on public.content_reports for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy content_reports_insert on public.content_reports for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_active()));

------------------------------------------------------------------ admin-only reads
grant select on public.contact_messages, public.audit_log to authenticated;
create policy messages_admin on public.contact_messages for select to authenticated using ((select private.is_admin()));
create policy audit_admin    on public.audit_log        for select to authenticated using ((select private.is_admin()));

------------------------------------------------------------------ callable functions
grant execute on function public.search_experiences, public.public_stats to anon, authenticated;
grant execute on function public.gw_hit, public.gw_login_wait, public.gw_login_result, public.gw_auth_event, public.gw_contact to anon, authenticated;
grant execute on function public.create_booking, public.cancel_booking, public.pay_booking_demo, public.create_review, public.join_activity,
  public.apply_provider, public.provider_private, public.submit_experience, public.archive_experience, public.delete_slot,
  public.provider_bookings, public.provider_set_booking, public.provider_stats,
  public.admin_overview, public.admin_users, public.admin_set_user, public.admin_review_provider, public.admin_review_experience,
  public.admin_set_booking, public.admin_moderate, public.admin_save_activity, public.admin_save_setting, public.admin_save_rate to authenticated;
grant execute on function public.apply_payment_event to service_role;
