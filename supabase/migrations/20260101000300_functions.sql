-- Business rules. Everything that touches money, seats, roles or moderation runs here, in one transaction,
-- so neither the browser nor the API layer can bypass it.
-- Errors use a stable upper-case code as the message; the API maps codes to translated text.

------------------------------------------------------------------ helpers
create function private.fail(code text) returns void language plpgsql set search_path = '' as $$
begin raise exception '%', code using errcode = 'P0001'; end $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and not is_suspended);
$$;

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and not is_suspended);
$$;

-- The caller's own approved provider id, or null.
create function private.my_provider_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.providers p join public.profiles u on u.id = p.owner_id
  where p.owner_id = (select auth.uid()) and p.status = 'approved' and not u.is_suspended;
$$;

create function private.owns_experience(exp uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.experiences where id = exp and provider_id = private.my_provider_id());
$$;

create function private.is_published(exp uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.experiences where id = exp and status = 'published');
$$;

create function private.require_user() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then perform private.fail('AUTH_REQUIRED'); end if;
  if not private.is_active() then perform private.fail('ACCOUNT_SUSPENDED'); end if;
  return auth.uid();
end $$;

create function private.require_admin() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if not private.is_admin() then perform private.fail('FORBIDDEN'); end if;
  return auth.uid();
end $$;

create function private.require_provider() returns uuid language plpgsql stable set search_path = '' as $$
declare pid uuid := private.my_provider_id();
begin
  if pid is null then perform private.fail('FORBIDDEN'); end if;
  return pid;
end $$;

create function private.setting(k text, fallback jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select value from public.site_settings where key = k), fallback);
$$;

create function private.notify(uid uuid, kind text, payload jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, data) select uid, kind, payload where uid is not null;
$$;

create function private.audit(act text, ttype text, tid text, m jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, meta) values (auth.uid(), act, ttype, tid, m);
$$;

-- Atomic fixed-window counter. Returns true while the caller is within the limit.
create function private.hit(p_bucket text, p_key text, p_limit int, p_window int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window) * p_window); n int;
begin
  insert into private.rate_limits as r (bucket, key, window_start) values (p_bucket, p_key, w)
  on conflict (bucket, key, window_start) do update set hits = r.hits + 1 returning hits into n;
  return n <= p_limit;
end $$;

------------------------------------------------------------------ triggers
create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.profiles    for each row execute function private.touch();
create trigger touch before update on public.providers   for each row execute function private.touch();
create trigger touch before update on public.bookings    for each row execute function private.touch();
create trigger touch before update on public.payments    for each row execute function private.touch();

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n text := btrim(regexp_replace(coalesce(new.raw_user_meta_data ->> 'full_name', ''), '[[:cntrl:]<>]', '', 'g'));
begin
  -- Role is never read from user-supplied metadata.
  insert into public.profiles (id, full_name, locale)
  values (new.id, case when char_length(n) >= 2 then left(n, 80) else 'Guest' end,
          case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'ar' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.refresh_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e uuid := coalesce(new.experience_id, old.experience_id);
begin
  update public.experiences set
    rating_avg   = coalesce((select round(avg(rating), 2) from public.reviews where experience_id = e and status = 'approved'), 0),
    rating_count = (select count(*) from public.reviews where experience_id = e and status = 'approved')
  where id = e;
  return null;
end $$;
create trigger refresh_rating after insert or delete or update of status, rating on public.reviews
  for each row execute function private.refresh_rating();

-- A provider's edit to a live or queued listing always sends it back to review.
create function private.experience_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - array['status','review_note','rating_avg','rating_count','booking_count','updated_at','search_text','reef_score'])
     is distinct from (to_jsonb(old) - array['status','review_note','rating_avg','rating_count','booking_count','updated_at','search_text','reef_score']) then
    new.updated_at := now();
    if auth.uid() is not null and not private.is_admin() and old.status in ('published', 'pending') then
      new.status := 'pending';
    end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger experience_guard before update on public.experiences
  for each row execute function private.experience_guard();

------------------------------------------------------------------ catalogue
create function public.search_experiences(
  p_q text default null, p_category text default null, p_place text default null,
  p_min_price numeric default null, p_max_price numeric default null,
  p_min_duration int default null, p_max_duration int default null,
  p_date date default null, p_people int default 1, p_reef boolean default false,
  p_sort text default 'popular', p_page int default 1, p_size int default 12
) returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  size int := least(greatest(coalesce(p_size, 12), 1), 48);
  page int := least(greatest(coalesce(p_page, 1), 1), 500);
  -- LIKE wildcards typed by a visitor are matched literally.
  -- Every word must appear, in any order: "غوص مرجان" finds "غوص بين الشعاب المرجانية".
  words text[] := array(select '%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    from unnest(string_to_array(regexp_replace(private.normalize_text(btrim(left(p_q, 80))), '\s+', ' ', 'g'), ' ')) w where w <> '');
  place text := '%' || replace(replace(replace(private.normalize_text(btrim(left(p_place, 80))), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  result jsonb;
begin
  with matched as (
    select e.*, c.slug as category, c.name_ar as category_ar, c.name_en as category_en
    from public.experiences e join public.categories c on c.id = e.category_id
    where e.status = 'published'
      and (cardinality(words) = 0 or (e.search_text like words[1] and e.search_text like all (words)))
      and (coalesce(btrim(p_place), '') = '' or private.normalize_text(e.location_ar || ' ' || e.location_en) like place)
      and (p_category is null or c.slug = p_category)
      and (p_min_price is null or e.price_jod >= p_min_price)
      and (p_max_price is null or e.price_jod <= p_max_price)
      and (p_min_duration is null or e.duration_min >= p_min_duration)
      and (p_max_duration is null or e.duration_min <= p_max_duration)
      and (not coalesce(p_reef, false) or (e.is_marine and e.reef_score >= 5))
      and (p_date is null or exists (
        select 1 from public.availability a
        where a.experience_id = e.id and a.status = 'open'
          and a.starts_at >= greatest(now(), p_date::timestamp at time zone 'Asia/Amman')
          and a.starts_at < (p_date + 1)::timestamp at time zone 'Asia/Amman'
          and a.capacity - a.seats_booked >= greatest(coalesce(p_people, 1), 1)))
  ), paged as (
    select * from matched m
    order by
      case when p_sort = 'price_asc'  then m.price_jod end asc,
      case when p_sort = 'price_desc' then m.price_jod end desc,
      case when p_sort = 'rating'     then m.rating_avg end desc,
      case when p_sort = 'rating'     then m.rating_count end desc,
      case when p_sort = 'duration'   then m.duration_min end asc,
      m.booking_count desc, m.reef_score desc, m.id
    limit size offset (page - 1) * size
  )
  select jsonb_build_object(
    'total', (select count(*) from matched), 'page', page, 'size', size,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'slug', p.slug, 'activity', p.activity, 'category', p.category,
      'category_ar', p.category_ar, 'category_en', p.category_en,
      'title_ar', p.title_ar, 'title_en', p.title_en, 'summary_ar', p.summary_ar, 'summary_en', p.summary_en,
      'location_ar', p.location_ar, 'location_en', p.location_en,
      'price_jod', p.price_jod, 'duration_min', p.duration_min, 'is_marine', p.is_marine,
      'reef_score', p.reef_score, 'rating_avg', p.rating_avg, 'rating_count', p.rating_count,
      'is_demo', p.is_demo, 'needs_certificate', p.needs_certificate,
      'image', (select to_jsonb(i) from (
          select asset_key, storage_path, alt_ar, alt_en from public.experience_images
          where experience_id = p.id and status = 'approved' order by sort, created_at limit 1) i)
    )) from paged p), '[]'::jsonb)
  ) into result;
  return result;
end $$;

create function public.public_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'experiences',      (select count(*) from public.experiences where status = 'published'),
    'demo_experiences', (select count(*) from public.experiences where status = 'published' and is_demo),
    'providers',        (select count(*) from public.providers where status = 'approved' and not is_demo),
    'bookings',         (select count(*) from public.bookings where status in ('confirmed', 'completed')),
    'pledges',          (select count(*) from public.reef_pledges),
    'reef_reports',     (select count(*) from public.reef_reports where status <> 'dismissed'),
    'reports_resolved', (select count(*) from public.reef_reports where status = 'resolved'),
    'initiatives',      (select count(*) from public.environmental_activities where is_open and starts_at > now()));
$$;

------------------------------------------------------------------ bookings
create function public.create_booking(
  p_slot uuid, p_participants int, p_expected_total numeric, p_key uuid,
  p_notes text default '', p_phone text default null, p_reef_pledge boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  s public.availability; e public.experiences; b public.bookings; owner uuid;
begin
  if p_key is null or p_participants is null or p_participants < 1 then perform private.fail('INVALID_INPUT'); end if;
  -- Same key = same click, retried. Return the first booking instead of making a second.
  select * into b from public.bookings where user_id = uid and idempotency_key = p_key;
  if found then return jsonb_build_object('id', b.id, 'reference', b.reference, 'status', b.status, 'total_jod', b.total_jod); end if;
  if not private.hit('booking-user', uid::text, 15, 3600) then perform private.fail('RATE_LIMITED'); end if;

  -- Row lock: concurrent bookings for one slot queue here, so the last seat is sold once.
  select * into s from public.availability where id = p_slot for update;
  if not found or s.status <> 'open' then perform private.fail('SLOT_UNAVAILABLE'); end if;
  if s.starts_at <= now() + interval '1 hour' then perform private.fail('SLOT_TOO_SOON'); end if;
  select * into e from public.experiences where id = s.experience_id;
  if e.status <> 'published' then perform private.fail('SLOT_UNAVAILABLE'); end if;
  select owner_id into owner from public.providers where id = e.provider_id and status = 'approved';
  if not found then perform private.fail('SLOT_UNAVAILABLE'); end if;
  if owner = uid then perform private.fail('OWN_EXPERIENCE'); end if;
  if p_participants < e.min_people or p_participants > e.max_people then perform private.fail('PARTICIPANTS_RANGE'); end if;
  if s.capacity - s.seats_booked < p_participants then perform private.fail('NOT_ENOUGH_SEATS'); end if;
  if e.is_marine and not coalesce(p_reef_pledge, false) then perform private.fail('REEF_PLEDGE_REQUIRED'); end if;
  -- The browser only says what it displayed. The price charged is always read from the table.
  if p_expected_total is distinct from e.price_jod * p_participants then perform private.fail('PRICE_CHANGED'); end if;

  insert into public.bookings (user_id, experience_id, provider_id, availability_id, booking_date, starts_at, participants,
      unit_price_jod, total_jod, contact_phone, notes, reef_pledge, status, idempotency_key)
  values (uid, e.id, e.provider_id, s.id, (s.starts_at at time zone 'Asia/Amman')::date, s.starts_at, p_participants,
      e.price_jod, e.price_jod * p_participants, nullif(btrim(p_phone), ''), left(coalesce(p_notes, ''), 500), coalesce(p_reef_pledge, false),
      case when e.instant_confirm then 'confirmed' else 'pending' end::public.booking_status, p_key)
  returning * into b;
  update public.availability set seats_booked = seats_booked + p_participants where id = s.id;
  update public.experiences set booking_count = booking_count + 1 where id = e.id;
  insert into public.payments (booking_id, amount_jod) values (b.id, b.total_jod);
  if e.is_marine then insert into public.reef_pledges (user_id) values (uid) on conflict do nothing; end if;
  perform private.notify(uid, 'booking_' || b.status, jsonb_build_object('reference', b.reference, 'title_ar', e.title_ar, 'title_en', e.title_en));
  perform private.notify(owner, 'provider_new_booking', jsonb_build_object('reference', b.reference, 'title_ar', e.title_ar, 'title_en', e.title_en));
  perform private.audit('booking.create', 'booking', b.id::text, jsonb_build_object('total', b.total_jod));
  return jsonb_build_object('id', b.id, 'reference', b.reference, 'status', b.status, 'total_jod', b.total_jod);
end $$;

-- Shared by user, provider and admin cancellation. Callers check permission first.
create function private.do_cancel(b public.bookings, who text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.experiences;
begin
  update public.bookings set status = 'cancelled', cancelled_by = who where id = b.id;
  update public.availability set seats_booked = greatest(seats_booked - b.participants, 0) where id = b.availability_id;
  update public.experiences set booking_count = greatest(booking_count - 1, 0) where id = b.experience_id returning * into e;
  -- A real gateway refund must be issued by the gateway; only demo payments flip here.
  update public.payments set status = 'refunded' where booking_id = b.id and status = 'demo_paid';
  perform private.notify(b.user_id, 'booking_cancelled', jsonb_build_object('reference', b.reference, 'by', who, 'title_ar', e.title_ar, 'title_en', e.title_en));
  if who <> 'provider' then
    perform private.notify((select owner_id from public.providers where id = b.provider_id), 'provider_booking_cancelled',
      jsonb_build_object('reference', b.reference, 'title_ar', e.title_ar, 'title_en', e.title_en));
  end if;
  perform private.audit('booking.cancel', 'booking', b.id::text, jsonb_build_object('by', who));
end $$;

create function public.cancel_booking(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); b public.bookings;
begin
  select * into b from public.bookings where id = p_id and user_id = uid for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if b.status not in ('pending', 'confirmed') then perform private.fail('INVALID_STATE'); end if;
  if b.starts_at < now() + make_interval(hours => (private.setting('cancel_window_hours', '24') #>> '{}')::int) then
    perform private.fail('TOO_LATE_TO_CANCEL');
  end if;
  perform private.do_cancel(b, 'user');
end $$;

create function public.pay_booking_demo(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); b public.bookings;
begin
  if private.setting('payment_mode', '"off"') #>> '{}' <> 'demo' then perform private.fail('PAYMENTS_OFF'); end if;
  select * into b from public.bookings where id = p_id and user_id = uid for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if b.status not in ('pending', 'confirmed') then perform private.fail('INVALID_STATE'); end if;
  update public.payments set status = 'demo_paid', gateway = 'demo' where booking_id = b.id and status in ('unpaid', 'failed');
  if not found then perform private.fail('INVALID_STATE'); end if;
  perform private.audit('payment.demo', 'booking', b.id::text);
end $$;

-- Called only by the payment-webhook Edge Function (service_role) after it has verified the signature.
create function public.apply_payment_event(p_event_id text, p_reference text, p_status text, p_amount numeric, p_external_ref text, p_gateway text)
returns text language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if p_status not in ('paid', 'failed', 'refunded') then perform private.fail('INVALID_INPUT'); end if;
  insert into private.payment_events (event_id, booking_ref, payload)
  values (p_event_id, p_reference, jsonb_build_object('status', p_status, 'amount', p_amount, 'ref', p_external_ref))
  on conflict do nothing;
  if not found then return 'duplicate'; end if;
  select * into b from public.bookings where reference = p_reference for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if p_amount is distinct from b.total_jod then perform private.fail('AMOUNT_MISMATCH'); end if;
  update public.payments set status = p_status::public.payment_status, external_ref = p_external_ref, gateway = p_gateway where booking_id = b.id;
  perform private.audit('payment.' || p_status, 'booking', b.id::text, jsonb_build_object('gateway', p_gateway));
  return 'applied';
end $$;

------------------------------------------------------------------ reviews, pledges, initiatives
create function public.create_review(p_booking uuid, p_rating int, p_comment text default '', p_reef_rating int default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); b public.bookings; n text; marine boolean; rid uuid;
begin
  select * into b from public.bookings where id = p_booking and user_id = uid;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if b.status <> 'completed' then perform private.fail('REVIEW_NOT_ALLOWED'); end if;
  if exists (select 1 from public.reviews where booking_id = b.id) then perform private.fail('ALREADY_REVIEWED'); end if;
  if not private.hit('review-user', uid::text, 10, 3600) then perform private.fail('RATE_LIMITED'); end if;
  if p_rating is null or p_rating not between 1 and 5 or p_reef_rating not between 1 and 5 then perform private.fail('INVALID_INPUT'); end if;
  select is_marine into marine from public.experiences where id = b.experience_id;
  select full_name into n from public.profiles where id = uid;
  -- Public name is "First L." so a full name is never exposed.
  n := split_part(n, ' ', 1) || coalesce(' ' || nullif(left(split_part(n, ' ', 2), 1), '') || '.', '');
  insert into public.reviews (booking_id, user_id, experience_id, author_name, rating, reef_rating, comment)
  values (b.id, uid, b.experience_id, n, p_rating, case when marine then p_reef_rating end, btrim(left(coalesce(p_comment, ''), 1000)))
  returning id into rid;
  return rid;
end $$;

create function public.join_activity(p_id uuid, p_join boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); a public.environmental_activities;
begin
  select * into a from public.environmental_activities where id = p_id for update;
  if not found or not a.is_open or a.starts_at < now() then perform private.fail('NOT_FOUND'); end if;
  if p_join then
    if exists (select 1 from public.environmental_participants where activity_id = p_id and user_id = uid) then return a.joined_count; end if;
    if a.joined_count >= a.capacity then perform private.fail('NOT_ENOUGH_SEATS'); end if;
    insert into public.environmental_participants values (p_id, uid);
    a.joined_count := a.joined_count + 1;
  else
    delete from public.environmental_participants where activity_id = p_id and user_id = uid;
    if found then a.joined_count := a.joined_count - 1; end if;
  end if;
  update public.environmental_activities set joined_count = a.joined_count where id = p_id;
  return a.joined_count;
end $$;

------------------------------------------------------------------ providers
create function public.apply_provider(p_name text, p_description text, p_phone text, p_license text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); pid uuid;
begin
  insert into public.providers (owner_id, business_name, description, contact_phone, license_number)
  values (uid, btrim(p_name), btrim(coalesce(p_description, '')), btrim(p_phone), nullif(btrim(p_license), ''))
  -- A rejected applicant may correct the details and reapply. A suspended one may not.
  on conflict (owner_id) do update set business_name = excluded.business_name, description = excluded.description,
    contact_phone = excluded.contact_phone, license_number = excluded.license_number, status = 'pending', review_note = null
    where public.providers.status in ('pending', 'rejected')
  returning id into pid;
  if pid is null then perform private.fail('INVALID_STATE'); end if;
  perform private.audit('provider.apply', 'provider', pid::text);
  return pid;
end $$;

create function public.submit_experience(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pid uuid := private.require_provider();
begin
  update public.experiences set status = 'pending', review_note = null
  where id = p_id and provider_id = pid and status in ('draft', 'rejected', 'archived');
  if not found then perform private.fail('INVALID_STATE'); end if;
  perform private.audit('experience.submit', 'experience', p_id::text);
end $$;

create function public.archive_experience(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pid uuid := private.require_provider();
begin
  update public.experiences set status = 'archived' where id = p_id and provider_id = pid and status <> 'archived';
  if not found then perform private.fail('INVALID_STATE'); end if;
  perform private.audit('experience.archive', 'experience', p_id::text);
end $$;

create function public.delete_slot(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare s public.availability;
begin
  perform private.require_provider();
  select * into s from public.availability where id = p_id for update;
  if not found or not private.owns_experience(s.experience_id) then perform private.fail('NOT_FOUND'); end if;
  -- A slot with any booking history is closed, never erased.
  if exists (select 1 from public.bookings where availability_id = p_id) then
    update public.availability set status = 'closed' where id = p_id;
    return 'closed';
  end if;
  delete from public.availability where id = p_id;
  return 'deleted';
end $$;

create function public.provider_bookings(p_status text default null, p_page int default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pid uuid := private.require_provider(); page int := greatest(coalesce(p_page, 1), 1);
begin
  return (with m as (
      select b.*, e.title_ar, e.title_en, u.full_name, pay.status as payment_status
      from public.bookings b join public.experiences e on e.id = b.experience_id
      left join public.profiles u on u.id = b.user_id left join public.payments pay on pay.booking_id = b.id
      where b.provider_id = pid and (p_status is null or b.status::text = p_status))
    select jsonb_build_object('total', (select count(*) from m), 'page', page, 'size', 20, 'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'reference', reference, 'title_ar', title_ar, 'title_en', title_en,
        'customer', full_name, 'phone', contact_phone, 'notes', notes, 'participants', participants, 'total_jod', total_jod,
        'starts_at', starts_at, 'status', status, 'payment_status', payment_status))
      from (select * from m order by starts_at desc, id limit 20 offset (page - 1) * 20) x), '[]')));
end $$;

create function public.provider_set_booking(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare pid uuid := private.require_provider(); b public.bookings; e public.experiences;
begin
  select * into b from public.bookings where id = p_id and provider_id = pid for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if p_status = 'confirmed' and b.status = 'pending' then
    update public.bookings set status = 'confirmed' where id = p_id;
  elsif p_status = 'completed' and b.status = 'confirmed' and b.starts_at <= now() then
    update public.bookings set status = 'completed' where id = p_id;
  elsif p_status = 'cancelled' and b.status in ('pending', 'confirmed') then
    perform private.do_cancel(b, 'provider'); return;
  else perform private.fail('INVALID_STATE'); end if;
  select * into e from public.experiences where id = b.experience_id;
  perform private.notify(b.user_id, 'booking_' || p_status, jsonb_build_object('reference', b.reference, 'title_ar', e.title_ar, 'title_en', e.title_en));
  perform private.audit('booking.' || p_status, 'booking', b.id::text);
end $$;

create function public.provider_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pid uuid := private.require_provider();
begin
  return jsonb_build_object(
    'experiences', (select count(*) from public.experiences where provider_id = pid and status <> 'archived'),
    'published',   (select count(*) from public.experiences where provider_id = pid and status = 'published'),
    'bookings',    (select count(*) from public.bookings where provider_id = pid and status <> 'cancelled'),
    'upcoming',    (select count(*) from public.bookings where provider_id = pid and status in ('pending', 'confirmed') and starts_at > now()),
    'estimated_jod', (select coalesce(sum(total_jod), 0) from public.bookings where provider_id = pid and status in ('confirmed', 'completed')),
    'completed_jod', (select coalesce(sum(total_jod), 0) from public.bookings where provider_id = pid and status = 'completed'),
    'reef_rating', (select round(avg(r.reef_rating), 1) from public.reviews r join public.experiences e on e.id = r.experience_id where e.provider_id = pid and r.status = 'approved'),
    'monthly', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'bookings', n, 'value', v) order by m), '[]') from (
        select g.m, count(b.id) n, coalesce(sum(b.total_jod), 0) v
        from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') g(m)
        left join public.bookings b on b.provider_id = pid and b.status <> 'cancelled' and date_trunc('month', b.created_at) = g.m
        group by g.m) t));
end $$;

------------------------------------------------------------------ administration
create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'users',       (select count(*) from public.profiles),
    'providers',   (select count(*) from public.providers where status = 'approved'),
    'experiences', (select count(*) from public.experiences where status = 'published'),
    'bookings',    (select count(*) from public.bookings),
    'value_jod',   (select coalesce(sum(total_jod), 0) from public.bookings where status in ('confirmed', 'completed')),
    'pledges',     (select count(*) from public.reef_pledges),
    'queue', jsonb_build_object(
      'providers',       (select count(*) from public.providers where status = 'pending'),
      'experiences',     (select count(*) from public.experiences where status = 'pending'),
      'images',          (select count(*) from public.experience_images where status = 'pending'),
      'reviews',         (select count(*) from public.reviews where status = 'pending'),
      'reef_reports',    (select count(*) from public.reef_reports where status in ('new', 'reviewing')),
      'content_reports', (select count(*) from public.content_reports where status in ('new', 'reviewing')),
      'messages',        (select count(*) from public.contact_messages where status = 'new')),
    'daily', (select jsonb_agg(jsonb_build_object('day', to_char(d, 'YYYY-MM-DD'), 'bookings', n, 'value', v) order by d) from (
        select g.d, count(b.id) n, coalesce(sum(b.total_jod) filter (where b.status <> 'cancelled'), 0) v
        from generate_series(current_date - 29, current_date, interval '1 day') g(d)
        left join public.bookings b on b.created_at >= g.d and b.created_at < g.d + interval '1 day' group by g.d) t),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('name_ar', name_ar, 'name_en', name_en, 'bookings', n) order by sort), '[]') from (
        select c.name_ar, c.name_en, c.sort, count(b.id) n from public.categories c
        left join public.experiences e on e.category_id = c.id
        left join public.bookings b on b.experience_id = e.id group by c.id) t),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.bookings group by status) t));
end $$;

create function public.admin_users(p_q text default null, p_page int default 1) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare page int := greatest(coalesce(p_page, 1), 1); q text := lower(btrim(coalesce(p_q, '')));
begin
  perform private.require_admin();
  return (with m as (
      select p.id, p.full_name, u.email, p.role, p.is_suspended, p.created_at, u.email_confirmed_at is not null as verified
      from public.profiles p join auth.users u on u.id = p.id
      where q = '' or strpos(lower(p.full_name), q) > 0 or strpos(lower(u.email), q) > 0)
    select jsonb_build_object('total', (select count(*) from m), 'page', page, 'size', 20, 'items',
      coalesce((select jsonb_agg(x) from (select * from m order by created_at desc, id limit 20 offset (page - 1) * 20) x), '[]')));
end $$;

create function public.admin_set_user(p_id uuid, p_role text, p_suspended boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin(); old public.profiles;
begin
  -- An admin cannot demote or lock themselves out, so at least one admin always remains.
  if p_id = me then perform private.fail('CANNOT_EDIT_SELF'); end if;
  if p_role is null or p_role not in ('user', 'provider', 'admin') or p_suspended is null then perform private.fail('INVALID_INPUT'); end if;
  select * into old from public.profiles where id = p_id for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if p_role = 'provider' and not exists (select 1 from public.providers where owner_id = p_id and status = 'approved') then
    perform private.fail('PROVIDER_NOT_APPROVED');
  end if;
  update public.profiles set role = p_role::public.app_role, is_suspended = p_suspended where id = p_id;
  if p_suspended then delete from auth.sessions where user_id = p_id; end if;
  perform private.audit('user.update', 'user', p_id::text,
    jsonb_build_object('role', p_role, 'suspended', p_suspended, 'old_role', old.role, 'old_suspended', old.is_suspended));
end $$;

create function public.admin_review_provider(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.providers;
begin
  perform private.require_admin();
  if p_status is null or p_status not in ('approved', 'rejected', 'suspended') then perform private.fail('INVALID_INPUT'); end if;
  update public.providers set status = p_status::public.provider_status, review_note = nullif(btrim(p_note), '') where id = p_id returning * into p;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if p_status = 'approved' then
    update public.profiles set role = 'provider' where id = p.owner_id and role = 'user';
  else
    update public.profiles set role = 'user' where id = p.owner_id and role = 'provider';
    -- Visitors must not be able to book with a provider who lost approval.
    update public.experiences set status = 'archived' where provider_id = p_id and status in ('published', 'pending');
  end if;
  perform private.notify(p.owner_id, 'provider_' || p_status, jsonb_build_object('note', p.review_note));
  perform private.audit('provider.' || p_status, 'provider', p_id::text);
end $$;

create function public.admin_review_experience(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.experiences; pst public.provider_status;
begin
  perform private.require_admin();
  if p_status is null or p_status not in ('published', 'rejected', 'archived') then perform private.fail('INVALID_INPUT'); end if;
  select * into e from public.experiences where id = p_id for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  select status into pst from public.providers where id = e.provider_id;
  if p_status = 'published' then
    if pst <> 'approved' then perform private.fail('PROVIDER_NOT_APPROVED'); end if;
    if e.status = 'draft' then perform private.fail('INVALID_STATE'); end if;
    -- House rule: nothing goes in the water without the core reef-care commitments.
    if e.is_marine and not e.reef_practices @> array['briefing', 'no_touch'] then perform private.fail('REEF_PRACTICES_REQUIRED'); end if;
  end if;
  update public.experiences set status = p_status::public.experience_status, review_note = nullif(btrim(p_note), '') where id = p_id;
  perform private.notify((select owner_id from public.providers where id = e.provider_id), 'experience_' || p_status,
    jsonb_build_object('title_ar', e.title_ar, 'title_en', e.title_en, 'note', nullif(btrim(p_note), '')));
  perform private.audit('experience.' || p_status, 'experience', p_id::text);
end $$;

create function public.admin_set_booking(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  perform private.require_admin();
  select * into b from public.bookings where id = p_id for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if p_status = 'cancelled' and b.status in ('pending', 'confirmed') then perform private.do_cancel(b, 'admin'); return;
  elsif p_status = 'confirmed' and b.status = 'pending' then update public.bookings set status = 'confirmed' where id = p_id;
  elsif p_status = 'completed' and b.status = 'confirmed' and b.starts_at <= now() then update public.bookings set status = 'completed' where id = p_id;
  else perform private.fail('INVALID_STATE'); end if;
  perform private.audit('booking.' || p_status, 'booking', p_id::text);
end $$;

-- One entry point for the simple approve/reject queues.
create function public.admin_moderate(p_kind text, p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare n int; uid uuid;
begin
  perform private.require_admin();
  if p_kind in ('review', 'image') then
    if p_status is null or p_status not in ('approved', 'rejected') then perform private.fail('INVALID_INPUT'); end if;
  elsif p_status is null or p_status not in ('new', 'reviewing', 'resolved', 'dismissed') then perform private.fail('INVALID_INPUT'); end if;
  case p_kind
    when 'review'         then update public.reviews           set status = p_status::public.moderation_status where id = p_id;
    when 'image'          then update public.experience_images set status = p_status::public.moderation_status where id = p_id;
    when 'content_report' then update public.content_reports   set status = p_status::public.report_status where id = p_id;
    when 'message'        then update public.contact_messages  set status = p_status::public.report_status where id = p_id;
    when 'reef_report'    then
      update public.reef_reports set status = p_status::public.report_status, admin_note = coalesce(nullif(btrim(p_note), ''), admin_note)
      where id = p_id returning user_id into uid;
      if uid is not null then perform private.notify(uid, 'reef_report_' || p_status, '{}'); end if;
      if not exists (select 1 from public.reef_reports where id = p_id) then perform private.fail('NOT_FOUND'); end if;
      perform private.audit('reef_report.' || p_status, p_kind, p_id::text); return;
    else perform private.fail('INVALID_INPUT');
  end case;
  get diagnostics n = row_count;
  if n = 0 then perform private.fail('NOT_FOUND'); end if;
  perform private.audit(p_kind || '.' || p_status, p_kind, p_id::text);
end $$;

create function public.admin_save_activity(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.environmental_activities; rid uuid;
begin
  perform private.require_admin();
  r := jsonb_populate_record(null::public.environmental_activities, p);
  if p_id is null then
    insert into public.environmental_activities (slug, title_ar, title_en, description_ar, description_en, location_ar, location_en,
      requirements_ar, requirements_en, needs_certificate, starts_at, capacity, is_open)
    values (r.slug, r.title_ar, r.title_en, r.description_ar, r.description_en, r.location_ar, r.location_en,
      coalesce(r.requirements_ar, '{}'), coalesce(r.requirements_en, '{}'), coalesce(r.needs_certificate, false), r.starts_at, r.capacity, coalesce(r.is_open, true))
    returning id into rid;
  else
    update public.environmental_activities set title_ar = r.title_ar, title_en = r.title_en, description_ar = r.description_ar,
      description_en = r.description_en, location_ar = r.location_ar, location_en = r.location_en,
      requirements_ar = coalesce(r.requirements_ar, '{}'), requirements_en = coalesce(r.requirements_en, '{}'),
      needs_certificate = coalesce(r.needs_certificate, false), starts_at = r.starts_at, capacity = r.capacity, is_open = coalesce(r.is_open, true)
    where id = p_id returning id into rid;
    if rid is null then perform private.fail('NOT_FOUND'); end if;
  end if;
  perform private.audit('activity.save', 'activity', rid::text);
  return rid;
end $$;

create function public.admin_save_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_key = 'payment_mode' and p_value #>> '{}' in ('demo', 'off') then null;
  elsif p_key = 'cancel_window_hours' and jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::numeric between 0 and 336 then
    p_value := to_jsonb(floor((p_value #>> '{}')::numeric)::int);
  elsif p_key = 'contact' and jsonb_typeof(p_value) = 'object' then null;
  else perform private.fail('INVALID_INPUT'); end if;
  insert into public.site_settings (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value, updated_at = now();
  perform private.audit('setting.save', 'setting', p_key);
end $$;

create function public.admin_save_rate(p_code text, p_units numeric, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  insert into public.currency_rates (code, units_per_jod, note) values (upper(p_code), p_units, left(coalesce(p_note, ''), 200))
  on conflict (code) do update set units_per_jod = excluded.units_per_jod, note = excluded.note, updated_at = now();
  perform private.audit('rate.save', 'currency', upper(p_code));
end $$;

------------------------------------------------------------------ API gateway (rate limits, login lockout, contact form)
-- These run before a user is known, so they cannot rely on auth.uid(). The API server proves itself with a secret
-- that never reaches the browser; only its hash is stored. This avoids giving the web tier the service_role key.
create function private.check_gateway(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.gateway where secret_hash = encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex')) then
    perform private.fail('GATEWAY_DENIED');
  end if;
end $$;

create function public.gw_hit(p_secret text, p_bucket text, p_key text, p_limit int, p_window int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_gateway(p_secret);
  return private.hit(p_bucket, p_key, p_limit, p_window);
end $$;

-- Seconds the caller must wait before another password attempt (0 = go ahead).
-- "pair" = this email from this network. "account" = this email from anywhere (distributed guessing).
create function public.gw_login_wait(p_secret text, p_email text, p_ip text) returns int
language plpgsql stable security definer set search_path = '' as $$
declare pair text := p_email || ':' || p_ip; w1 int; w2 int := 0;
begin
  perform private.check_gateway(p_secret);
  select ceil(extract(epoch from locked_until - now())) into w1 from private.login_guard where scope = 'pair' and key = pair and locked_until > now();
  -- Networks this person signed in from before are exempt from the account-wide lock,
  -- so an attacker cannot lock the real owner out.
  if not exists (select 1 from private.known_logins where pair_key = pair and last_seen > now() - interval '60 days') then
    select ceil(extract(epoch from locked_until - now())) into w2 from private.login_guard where scope = 'account' and key = p_email and locked_until > now();
  end if;
  return greatest(coalesce(w1, 0), coalesce(w2, 0));
end $$;

create function public.gw_login_result(p_secret text, p_email text, p_ip text, p_ok boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare pair text := p_email || ':' || p_ip; g private.login_guard; wait int := 0;
begin
  perform private.check_gateway(p_secret);
  insert into private.auth_events (event, email_hash, ip_hash) values (case when p_ok then 'login.ok' else 'login.fail' end, p_email, p_ip);
  if p_ok then
    delete from private.login_guard where scope = 'pair' and key = pair;
    insert into private.known_logins (pair_key) values (pair) on conflict (pair_key) do update set last_seen = now();
    return 0;
  end if;
  -- 3 consecutive failures: wait 5 minutes, then 10, 20, 40, capped at 60.
  insert into private.login_guard as l (scope, key, fails) values ('pair', pair, 1)
  on conflict (scope, key) do update set last_fail = now(),
    fails = case when l.last_fail < now() - interval '24 hours' then 1 else l.fails + 1 end,
    level = case when l.last_fail < now() - interval '24 hours' then 0 else l.level end
  returning * into g;
  if g.fails >= 3 then
    wait := least(300 * (2 ^ g.level)::int, 3600);
    update private.login_guard set fails = 0, level = least(level + 1, 6), locked_until = now() + make_interval(secs => wait) where scope = 'pair' and key = pair;
  end if;
  insert into private.login_guard as l (scope, key, fails) values ('account', p_email, 1)
  on conflict (scope, key) do update set last_fail = now(), fails = case when l.last_fail < now() - interval '15 minutes' then 1 else l.fails + 1 end
  returning * into g;
  if g.fails >= 20 then
    update private.login_guard set fails = 0, locked_until = now() + interval '5 minutes' where scope = 'account' and key = p_email;
  end if;
  return wait;
end $$;

create function public.gw_auth_event(p_secret text, p_event text, p_email text, p_ip text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_gateway(p_secret);
  insert into private.auth_events (event, email_hash, ip_hash) values (left(p_event, 40), p_email, p_ip);
end $$;

create function public.gw_contact(p_secret text, p_name text, p_email text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_gateway(p_secret);
  insert into public.contact_messages (name, email, message) values (btrim(p_name), lower(btrim(p_email)), btrim(p_message));
end $$;

------------------------------------------------------------------ maintenance (run by pg_cron)
create function private.maintenance() returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.bookings set status = 'completed' where status = 'confirmed' and starts_at < now() - interval '12 hours';
  delete from private.rate_limits  where window_start < now() - interval '1 day';
  delete from private.login_guard  where last_fail < now() - interval '2 days';
  delete from private.known_logins where last_seen < now() - interval '90 days';
  delete from private.auth_events  where created_at < now() - interval '180 days';
end $$;

-- Keeps DEMO listings bookable. Real listings only ever get slots from their provider.
create function private.refresh_demo_slots() returns void language sql security definer set search_path = '' as $$
  insert into public.availability (experience_id, starts_at, capacity)
  select e.id, ((current_date + d) + t)::timestamp at time zone 'Asia/Amman', e.max_people
  from public.experiences e
  cross join generate_series(1, 45) d
  cross join unnest(case when e.duration_min >= 240 then array[time '08:00'] else array[time '09:00', time '15:00'] end) t
  -- Leave gaps so the calendar looks and behaves like a real one.
  where e.is_demo and e.status = 'published' and (d + get_byte(decode(md5(e.slug), 'hex'), 0)) % 4 <> 0
  on conflict do nothing;
$$;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('lte-maintenance', '17 * * * *', 'select private.maintenance()');
  perform cron.schedule('lte-demo-slots', '40 1 * * *', 'select private.refresh_demo_slots()');
exception when others then
  raise notice 'pg_cron is not available (%). Schedule private.maintenance() another way; see README.', sqlerrm;
end $$;
