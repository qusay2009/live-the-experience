-- Each index below serves a query the API runs. Primary keys and unique constraints already cover:
-- experiences.slug, bookings(user_id, idempotency_key), availability(experience_id, starts_at), favorites(user_id, ...).

-- Catalogue: only published rows are ever searched by visitors, so the indexes are partial and small.
create index experiences_category_idx on public.experiences (category_id, booking_count desc) where status = 'published';
create index experiences_price_idx    on public.experiences (price_jod) where status = 'published';
create index experiences_rating_idx   on public.experiences (rating_avg desc, rating_count desc) where status = 'published';
create index experiences_search_idx   on public.experiences using gin (search_text extensions.gin_trgm_ops);
create index experiences_provider_idx on public.experiences (provider_id);
-- Admin review queue.
create index experiences_pending_idx  on public.experiences (updated_at) where status = 'pending';

create index experience_images_exp_idx     on public.experience_images (experience_id, sort);
create index experience_images_pending_idx on public.experience_images (created_at) where status = 'pending';

-- "Which experiences have a free seat on this date?"
create index availability_open_idx on public.availability (starts_at, experience_id) where status = 'open';

create index bookings_user_idx         on public.bookings (user_id, starts_at desc);
create index bookings_provider_idx     on public.bookings (provider_id, booking_date desc);
create index bookings_experience_idx   on public.bookings (experience_id);
create index bookings_availability_idx on public.bookings (availability_id);
create index bookings_status_idx       on public.bookings (status, starts_at);

create index reviews_experience_idx on public.reviews (experience_id, created_at desc) where status = 'approved';
create index reviews_user_idx       on public.reviews (user_id);
create index reviews_pending_idx    on public.reviews (created_at) where status = 'pending';

create index favorites_experience_idx     on public.favorites (experience_id);
create index notifications_user_idx       on public.notifications (user_id, created_at desc);
create index env_activities_upcoming_idx  on public.environmental_activities (starts_at) where is_open;
create index env_participants_user_idx    on public.environmental_participants (user_id);
create index reef_reports_status_idx      on public.reef_reports (status, created_at desc);
create index reef_reports_user_idx        on public.reef_reports (user_id);
create index content_reports_status_idx   on public.content_reports (status, created_at desc);
create index audit_log_created_idx        on public.audit_log (created_at desc);
create index rate_limits_window_idx       on private.rate_limits (window_start);
create index auth_events_created_idx      on private.auth_events (created_at desc);
