-- Expanded production data model, live provider notification bell enrichment,
-- booking status audit trail, add-ons, FAQs, payouts, promo codes, support desk, and resilience helpers.

------------------------------------------------------------------ notification preferences & delivery log
create table public.notification_preferences (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  bell_enabled   boolean not null default true,
  booking_alerts boolean not null default true,
  review_alerts  boolean not null default true,
  payment_alerts boolean not null default true,
  email_enabled  boolean not null default true,
  updated_at     timestamptz not null default now()
);

create table public.notification_deliveries (
  id              uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  channel         text not null check (channel in ('bell', 'email', 'webhook')),
  status          text not null default 'sent' check (status in ('queued', 'sent', 'failed', 'skipped')),
  attempts        smallint not null default 1 check (attempts between 0 and 10),
  last_error      text check (char_length(last_error) <= 500),
  delivered_at    timestamptz,
  created_at      timestamptz not null default now()
);

------------------------------------------------------------------ booking lifecycle history
create table public.booking_status_history (
  id          bigint generated always as identity primary key,
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  from_status public.booking_status,
  to_status   public.booking_status not null,
  changed_by  uuid references public.profiles (id) on delete set null,
  note        text not null default '' check (char_length(note) <= 500),
  created_at  timestamptz not null default now()
);

------------------------------------------------------------------ structured experience details (FAQs & add-ons)
create table public.experience_faqs (
  id            uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.experiences (id) on delete cascade,
  question_ar   text not null check (char_length(question_ar) between 5 and 240),
  question_en   text not null check (char_length(question_en) between 5 and 240),
  answer_ar     text not null check (char_length(answer_ar) between 5 and 1000),
  answer_en     text not null check (char_length(answer_en) between 5 and 1000),
  sort          smallint not null default 0,
  created_at    timestamptz not null default now()
);

create table public.experience_addons (
  id            uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.experiences (id) on delete cascade,
  title_ar      text not null check (char_length(title_ar) between 2 and 120),
  title_en      text not null check (char_length(title_en) between 2 and 120),
  price_jod     numeric(10, 2) not null check (price_jod >= 0 and price_jod <= 1000),
  per_person    boolean not null default true,
  is_active     boolean not null default true,
  sort          smallint not null default 0,
  created_at    timestamptz not null default now()
);

create table public.booking_addons (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null references public.bookings (id) on delete cascade,
  addon_id       uuid references public.experience_addons (id) on delete set null,
  title_ar       text not null,
  title_en       text not null,
  quantity       smallint not null default 1 check (quantity between 1 and 100),
  unit_price_jod numeric(10, 2) not null check (unit_price_jod >= 0),
  total_jod      numeric(10, 2) generated always as (unit_price_jod * quantity) stored,
  created_at     timestamptz not null default now()
);

------------------------------------------------------------------ provider payouts ledger
create table public.provider_payouts (
  id           uuid primary key default gen_random_uuid(),
  provider_id  uuid not null references public.providers (id) on delete restrict,
  period_start date not null,
  period_end   date not null,
  gross_jod    numeric(12, 2) not null check (gross_jod >= 0),
  fee_jod      numeric(12, 2) not null default 0 check (fee_jod >= 0),
  net_jod      numeric(12, 2) not null check (net_jod >= 0),
  status       text not null default 'pending' check (status in ('pending', 'processing', 'paid', 'hold')),
  reference    text unique check (char_length(reference) <= 100),
  note         text not null default '' check (char_length(note) <= 500),
  paid_at      timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (period_end >= period_start),
  check (net_jod = gross_jod - fee_jod)
);

------------------------------------------------------------------ promo codes & redemptions
create table public.promo_codes (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique check (code ~ '^[A-Z0-9_-]{3,32}$'),
  percent_off     numeric(5, 2) check (percent_off > 0 and percent_off <= 100),
  amount_off_jod  numeric(10, 2) check (amount_off_jod > 0 and amount_off_jod <= 1000),
  min_total_jod   numeric(10, 2) not null default 0 check (min_total_jod >= 0),
  max_uses        integer check (max_uses > 0),
  uses_count      integer not null default 0 check (uses_count >= 0),
  starts_at       timestamptz not null default now(),
  ends_at         timestamptz,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  check (num_nonnulls(percent_off, amount_off_jod) = 1),
  check (ends_at is null or ends_at > starts_at),
  check (max_uses is null or uses_count <= max_uses)
);

create table public.promo_redemptions (
  id           uuid primary key default gen_random_uuid(),
  promo_id     uuid not null references public.promo_codes (id) on delete restrict,
  booking_id   uuid not null unique references public.bookings (id) on delete cascade,
  user_id      uuid references public.profiles (id) on delete set null,
  discount_jod numeric(10, 2) not null check (discount_jod >= 0),
  created_at   timestamptz not null default now()
);

------------------------------------------------------------------ support desk
create table public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  reference   text not null unique default 'SUP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  user_id     uuid references public.profiles (id) on delete set null,
  booking_id  uuid references public.bookings (id) on delete set null,
  subject     text not null check (char_length(subject) between 4 and 160),
  category    text not null default 'general' check (category in ('general', 'booking', 'payment', 'provider', 'technical')),
  priority    text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status      text not null default 'open' check (status in ('open', 'pending', 'resolved', 'closed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.support_messages (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references public.support_tickets (id) on delete cascade,
  sender_id  uuid references public.profiles (id) on delete set null,
  body       text not null check (char_length(body) between 1 and 2000),
  is_staff   boolean not null default false,
  created_at timestamptz not null default now()
);

------------------------------------------------------------------ uptime, health & backups logs
create table public.system_health_events (
  id         bigint generated always as identity primary key,
  service    text not null check (char_length(service) between 2 and 60),
  level      text not null default 'info' check (level in ('info', 'warn', 'error', 'critical')),
  message    text not null check (char_length(message) <= 500),
  meta       jsonb not null default '{}',
  resolved   boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.data_backups_log (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('daily', 'weekly', 'manual', 'migration')),
  status     text not null check (status in ('started', 'ok', 'failed')),
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  location   text check (char_length(location) <= 300),
  note       text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

------------------------------------------------------------------ indexes
create index notif_deliveries_user_idx     on public.notification_deliveries (user_id, created_at desc);
create index notif_deliveries_status_idx   on public.notification_deliveries (status, created_at) where status in ('queued', 'failed');
create index booking_history_booking_idx   on public.booking_status_history (booking_id, created_at desc);
create index experience_faqs_exp_idx       on public.experience_faqs (experience_id, sort);
create index experience_addons_exp_idx     on public.experience_addons (experience_id, sort) where is_active;
create index booking_addons_booking_idx    on public.booking_addons (booking_id);
create index provider_payouts_prov_idx     on public.provider_payouts (provider_id, period_end desc);
create index promo_codes_active_idx        on public.promo_codes (code) where is_active;
create index promo_redemptions_user_idx    on public.promo_redemptions (user_id, created_at desc);
create index support_tickets_user_idx      on public.support_tickets (user_id, created_at desc);
create index support_tickets_status_idx    on public.support_tickets (status, priority, updated_at desc);
create index support_messages_ticket_idx   on public.support_messages (ticket_id, created_at asc);
create index system_health_created_idx     on public.system_health_events (created_at desc);
create index system_health_open_idx        on public.system_health_events (level, created_at desc) where not resolved;
create index data_backups_created_idx      on public.data_backups_log (created_at desc);

create trigger touch before update on public.notification_preferences for each row execute function private.touch();
create trigger touch before update on public.provider_payouts         for each row execute function private.touch();
create trigger touch before update on public.support_tickets          for each row execute function private.touch();

------------------------------------------------------------------ RLS policies
alter table public.notification_preferences enable row level security;
alter table public.notification_deliveries  enable row level security;
alter table public.booking_status_history   enable row level security;
alter table public.experience_faqs          enable row level security;
alter table public.experience_addons        enable row level security;
alter table public.booking_addons           enable row level security;
alter table public.provider_payouts         enable row level security;
alter table public.promo_codes              enable row level security;
alter table public.promo_redemptions        enable row level security;
alter table public.support_tickets          enable row level security;
alter table public.support_messages         enable row level security;
alter table public.system_health_events     enable row level security;
alter table public.data_backups_log         enable row level security;

revoke all on public.notification_preferences, public.notification_deliveries, public.booking_status_history,
  public.experience_faqs, public.experience_addons, public.booking_addons, public.provider_payouts,
  public.promo_codes, public.promo_redemptions, public.support_tickets, public.support_messages,
  public.system_health_events, public.data_backups_log from anon, authenticated;

grant select on public.experience_faqs, public.experience_addons to anon, authenticated;
grant insert, update, delete on public.experience_faqs, public.experience_addons to authenticated;
grant select on public.notification_preferences, public.notification_deliveries, public.booking_status_history,
  public.booking_addons, public.provider_payouts, public.promo_redemptions, public.support_tickets,
  public.support_messages to authenticated;
grant insert on public.support_tickets, public.support_messages to authenticated;
grant select on public.promo_codes, public.system_health_events, public.data_backups_log to authenticated;

create policy notif_prefs_read on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy notif_deliveries_read on public.notification_deliveries for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy booking_history_read on public.booking_status_history for select to authenticated
  using ((select private.is_admin()) or exists (
    select 1 from public.bookings b where b.id = booking_id and (b.user_id = (select auth.uid()) or b.provider_id = (select private.my_provider_id()))
  ));

create policy faqs_read on public.experience_faqs for select using ((select private.is_published(experience_id)) or (select private.owns_experience(experience_id)) or (select private.is_admin()));
create policy faqs_write on public.experience_faqs for all to authenticated
  using ((select private.owns_experience(experience_id)) or (select private.is_admin()))
  with check ((select private.owns_experience(experience_id)) or (select private.is_admin()));

create policy addons_read on public.experience_addons for select using ((is_active and (select private.is_published(experience_id))) or (select private.owns_experience(experience_id)) or (select private.is_admin()));
create policy addons_write on public.experience_addons for all to authenticated
  using ((select private.owns_experience(experience_id)) or (select private.is_admin()))
  with check ((select private.owns_experience(experience_id)) or (select private.is_admin()));

create policy booking_addons_read on public.booking_addons for select to authenticated
  using ((select private.is_admin()) or exists (
    select 1 from public.bookings b where b.id = booking_id and (b.user_id = (select auth.uid()) or b.provider_id = (select private.my_provider_id()))
  ));

create policy payouts_read on public.provider_payouts for select to authenticated
  using (provider_id = (select private.my_provider_id()) or (select private.is_admin()));

create policy promos_admin on public.promo_codes for select to authenticated using ((select private.is_admin()));
create policy promo_redemptions_read on public.promo_redemptions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy support_tickets_read on public.support_tickets for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy support_tickets_create on public.support_tickets for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy support_messages_read on public.support_messages for select to authenticated
  using ((select private.is_admin()) or exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid())));
create policy support_messages_create on public.support_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and not is_staff and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid())));

create policy health_admin on public.system_health_events for select to authenticated using ((select private.is_admin()));
create policy backups_admin on public.data_backups_log for select to authenticated using ((select private.is_admin()));

------------------------------------------------------------------ triggers & smarter notifications
create or replace function private.notify(uid uuid, kind text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  nid uuid;
  prefs public.notification_preferences;
  allow boolean := true;
begin
  if uid is null then return; end if;
  select * into prefs from public.notification_preferences where user_id = uid;
  if found then
    if not prefs.bell_enabled then allow := false;
    elsif kind like '%booking%' and not prefs.booking_alerts then allow := false;
    elsif kind like '%review%' and not prefs.review_alerts then allow := false;
    elsif kind like '%payment%' and not prefs.payment_alerts then allow := false;
    end if;
  end if;
  if not allow then return; end if;
  insert into public.notifications (user_id, type, data) values (uid, kind, coalesce(payload, '{}'::jsonb)) returning id into nid;
  insert into public.notification_deliveries (notification_id, user_id, channel, status, delivered_at)
  values (nid, uid, 'bell', 'sent', now());
end $$;

create function private.notify_admins(kind text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.profiles where role = 'admin' and not is_suspended loop
    perform private.notify(r.id, kind, payload);
  end loop;
end $$;

create function private.log_booking_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by, note)
    values (new.id, null, new.status, auth.uid(), 'created');
  elsif new.status is distinct from old.status then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), coalesce(new.cancelled_by, ''));
  end if;
  return new;
end $$;
create trigger log_booking_status after insert or update of status on public.bookings
  for each row execute function private.log_booking_status();

-- Enrich provider new-booking notification with customer name, guests, total, and time.
create or replace function public.create_booking(
  p_slot uuid, p_participants int, p_expected_total numeric, p_key uuid,
  p_notes text default '', p_phone text default null, p_reef_pledge boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_user();
  s public.availability; e public.experiences; b public.bookings; owner uuid; cname text;
begin
  if p_key is null or p_participants is null or p_participants < 1 then perform private.fail('INVALID_INPUT'); end if;
  select * into b from public.bookings where user_id = uid and idempotency_key = p_key;
  if found then return jsonb_build_object('id', b.id, 'reference', b.reference, 'status', b.status, 'total_jod', b.total_jod); end if;
  if not private.hit('booking-user', uid::text, 15, 3600) then perform private.fail('RATE_LIMITED'); end if;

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
  if p_expected_total is distinct from e.price_jod * p_participants then perform private.fail('PRICE_CHANGED'); end if;

  select full_name into cname from public.profiles where id = uid;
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

  perform private.notify(uid, 'booking_' || b.status, jsonb_build_object(
    'booking_id', b.id, 'reference', b.reference, 'title_ar', e.title_ar, 'title_en', e.title_en, 'total_jod', b.total_jod, 'participants', b.participants, 'starts_at', b.starts_at));
  perform private.notify(owner, 'provider_new_booking', jsonb_build_object(
    'booking_id', b.id, 'experience_id', e.id, 'reference', b.reference, 'title_ar', e.title_ar, 'title_en', e.title_en,
    'customer_name', coalesce(cname, 'Guest'), 'participants', b.participants, 'total_jod', b.total_jod, 'starts_at', b.starts_at));
  perform private.audit('booking.create', 'booking', b.id::text, jsonb_build_object('total', b.total_jod));
  return jsonb_build_object('id', b.id, 'reference', b.reference, 'status', b.status, 'total_jod', b.total_jod);
end $$;

-- Notify provider on payment confirmation and on new reviews, notify admins on new applications/submissions.
create function private.after_payment_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; e public.experiences; owner uuid;
begin
  if new.status in ('paid', 'demo_paid') and old.status is distinct from new.status then
    select * into b from public.bookings where id = new.booking_id;
    select * into e from public.experiences where id = b.experience_id;
    select owner_id into owner from public.providers where id = b.provider_id;
    perform private.notify(owner, 'provider_payment_received', jsonb_build_object(
      'booking_id', b.id, 'reference', b.reference, 'title_ar', e.title_ar, 'title_en', e.title_en, 'total_jod', new.amount_jod));
  end if;
  return new;
end $$;
create trigger after_payment_notify after update of status on public.payments
  for each row execute function private.after_payment_notify();

create function private.after_review_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e public.experiences; owner uuid;
begin
  if new.is_demo then return new; end if;
  select * into e from public.experiences where id = new.experience_id;
  select owner_id into owner from public.providers where id = e.provider_id;
  perform private.notify(owner, 'provider_new_review', jsonb_build_object(
    'experience_id', e.id, 'title_ar', e.title_ar, 'title_en', e.title_en, 'rating', new.rating));
  return new;
end $$;
create trigger after_review_notify after insert on public.reviews
  for each row execute function private.after_review_notify();

create function private.after_provider_submit_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    perform private.notify_admins('admin_new_provider', jsonb_build_object('provider_id', new.id, 'note', new.business_name));
  end if;
  return new;
end $$;
create trigger after_provider_submit_notify after insert or update of status on public.providers
  for each row execute function private.after_provider_submit_notify();

create function private.after_exp_submit_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    perform private.notify_admins('admin_experience_submitted', jsonb_build_object('experience_id', new.id, 'title_ar', new.title_ar, 'title_en', new.title_en));
  end if;
  return new;
end $$;
create trigger after_exp_submit_notify after insert or update of status on public.experiences
  for each row execute function private.after_exp_submit_notify();

------------------------------------------------------------------ notification prefs, health check & maintenance RPCs
create function public.get_notification_prefs() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); r public.notification_preferences;
begin
  select * into r from public.notification_preferences where user_id = uid;
  if not found then
    return jsonb_build_object('bell_enabled', true, 'booking_alerts', true, 'review_alerts', true, 'payment_alerts', true, 'email_enabled', true);
  end if;
  return jsonb_build_object('bell_enabled', r.bell_enabled, 'booking_alerts', r.booking_alerts, 'review_alerts', r.review_alerts, 'payment_alerts', r.payment_alerts, 'email_enabled', r.email_enabled);
end $$;

create function public.save_notification_prefs(
  p_bell boolean default null, p_booking boolean default null, p_review boolean default null,
  p_payment boolean default null, p_email boolean default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_user(); r public.notification_preferences;
begin
  insert into public.notification_preferences (user_id, bell_enabled, booking_alerts, review_alerts, payment_alerts, email_enabled)
  values (uid, coalesce(p_bell, true), coalesce(p_booking, true), coalesce(p_review, true), coalesce(p_payment, true), coalesce(p_email, true))
  on conflict (user_id) do update set
    bell_enabled   = coalesce(p_bell, public.notification_preferences.bell_enabled),
    booking_alerts = coalesce(p_booking, public.notification_preferences.booking_alerts),
    review_alerts  = coalesce(p_review, public.notification_preferences.review_alerts),
    payment_alerts = coalesce(p_payment, public.notification_preferences.payment_alerts),
    email_enabled  = coalesce(p_email, public.notification_preferences.email_enabled),
    updated_at     = now()
  returning * into r;
  return jsonb_build_object('bell_enabled', r.bell_enabled, 'booking_alerts', r.booking_alerts, 'review_alerts', r.review_alerts, 'payment_alerts', r.payment_alerts, 'email_enabled', r.email_enabled);
end $$;

create function public.health_check() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ok', true,
    'tables', (select count(*) from information_schema.tables where table_schema = 'public'),
    'experiences', (select count(*) from public.experiences where status = 'published'),
    'ts', now());
$$;

create function private.cleanup_old_records() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare rl int; ae int; he int;
begin
  delete from private.rate_limits where window_start < now() - interval '2 days';
  get diagnostics rl = row_count;
  delete from private.auth_events where created_at < now() - interval '90 days';
  get diagnostics ae = row_count;
  delete from public.system_health_events where resolved and created_at < now() - interval '30 days';
  get diagnostics he = row_count;
  return jsonb_build_object('rate_limits_deleted', rl, 'auth_events_deleted', ae, 'health_events_deleted', he);
end $$;

revoke execute on function private.notify_admins(text, jsonb), private.cleanup_old_records() from public, anon, authenticated;
revoke execute on function public.get_notification_prefs(), public.save_notification_prefs(boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.get_notification_prefs(), public.save_notification_prefs(boolean, boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.health_check() to anon, authenticated;
