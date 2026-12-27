-- LIVE THE EXPERIENCE: tables, types and constraints.
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;

create type public.app_role          as enum ('user', 'provider', 'admin');
create type public.provider_status   as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.experience_status as enum ('draft', 'pending', 'published', 'rejected', 'archived');
create type public.moderation_status as enum ('pending', 'approved', 'rejected');
create type public.slot_status       as enum ('open', 'closed');
create type public.booking_status    as enum ('pending', 'confirmed', 'completed', 'cancelled');
create type public.payment_status    as enum ('unpaid', 'demo_paid', 'paid', 'failed', 'refunded');
create type public.report_status     as enum ('new', 'reviewing', 'resolved', 'dismissed');
create type public.reef_report_type  as enum ('litter', 'damaged_coral', 'bleaching', 'anchoring', 'fishing_gear', 'pollution', 'other');

-- Folds Arabic spelling variants so that "الشعاب المرجانيه" finds "الشُّعاب المرجانية".
create function private.normalize_text(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select translate(
    regexp_replace(lower(coalesce(t, '')), '[\u064B-\u065F\u0670\u0640]', '', 'g'),
    'أإآٱةىؤئ', 'ااااهيوي');
$$;

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  full_name    text not null check (char_length(full_name) between 2 and 80),
  avatar_path  text check (char_length(avatar_path) <= 200),
  role         public.app_role not null default 'user',
  locale       text not null default 'ar' check (locale in ('ar', 'en')),
  is_suspended boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.categories (
  id             smallint primary key,
  slug           text not null unique check (slug ~ '^[a-z][a-z-]{1,30}$'),
  name_ar        text not null,
  name_en        text not null,
  description_ar text not null,
  description_en text not null,
  sort           smallint not null default 0
);

create table public.providers (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid unique references public.profiles (id) on delete set null,
  business_name  text not null check (char_length(business_name) between 2 and 120),
  description    text not null default '' check (char_length(description) <= 1500),
  contact_phone  text check (contact_phone ~ '^\+?[0-9 ()-]{7,20}$'),
  license_number text check (char_length(license_number) <= 80),
  status         public.provider_status not null default 'pending',
  review_note    text check (char_length(review_note) <= 500),
  is_demo        boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.experiences (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 90),
  provider_id     uuid not null references public.providers (id) on delete cascade,
  category_id     smallint not null references public.categories (id),
  activity        text not null check (activity ~ '^[a-z][a-z-]{1,40}$'),
  title_ar        text not null check (char_length(title_ar) between 4 and 120),
  title_en        text not null check (char_length(title_en) between 4 and 120),
  summary_ar      text not null check (char_length(summary_ar) between 10 and 300),
  summary_en      text not null check (char_length(summary_en) between 10 and 300),
  description_ar  text not null check (char_length(description_ar) between 30 and 5000),
  description_en  text not null check (char_length(description_en) between 30 and 5000),
  price_jod       numeric(10, 2) not null check (price_jod >= 0 and price_jod <= 5000),
  duration_min    integer not null check (duration_min between 15 and 1440),
  location_ar     text not null check (char_length(location_ar) between 2 and 120),
  location_en     text not null check (char_length(location_en) between 2 and 120),
  lat             numeric(8, 5) check (lat between 29.2 and 30.2),
  lng             numeric(8, 5) check (lng between 34.8 and 35.9),
  min_people      smallint not null default 1 check (min_people >= 1),
  max_people      smallint not null check (max_people <= 100),
  min_age         smallint not null default 0 check (min_age between 0 and 99),
  is_marine       boolean not null default false,
  needs_certificate boolean not null default false,
  safety_ar       text[] not null default '{}' check (cardinality(safety_ar) <= 12),
  safety_en       text[] not null default '{}' check (cardinality(safety_en) <= 12),
  terms_ar        text[] not null default '{}' check (cardinality(terms_ar) <= 12),
  terms_en        text[] not null default '{}' check (cardinality(terms_en) <= 12),
  -- Reef care practices the provider commits to; reviewed by an admin before publishing.
  reef_practices  text[] not null default '{}'
    check (reef_practices <@ array['briefing','no_touch','mooring','small_groups','no_feeding','reef_safe_sunscreen','no_plastic','reports_damage']),
  reef_score      smallint generated always as (cardinality(reef_practices)::smallint) stored,
  instant_confirm boolean not null default true,
  status          public.experience_status not null default 'draft',
  review_note     text check (char_length(review_note) <= 500),
  is_demo         boolean not null default false,
  rating_avg      numeric(3, 2) not null default 0,
  rating_count    integer not null default 0,
  booking_count   integer not null default 0,
  search_text     text generated always as (
    private.normalize_text(title_ar || ' ' || title_en || ' ' || summary_ar || ' ' || summary_en || ' ' || location_ar || ' ' || location_en)
  ) stored,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (max_people >= min_people),
  check ((lat is null) = (lng is null))
);

create table public.experience_images (
  id            uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.experiences (id) on delete cascade,
  -- Exactly one source: a photo bundled with the site, or one uploaded to Storage.
  asset_key     text check (asset_key ~ '^[a-z0-9-]{2,60}$'),
  storage_path  text unique check (char_length(storage_path) <= 200),
  alt_ar        text not null default '' check (char_length(alt_ar) <= 200),
  alt_en        text not null default '' check (char_length(alt_en) <= 200),
  sort          smallint not null default 0,
  status        public.moderation_status not null default 'pending',
  created_at    timestamptz not null default now(),
  check (num_nonnulls(asset_key, storage_path) = 1)
);

create table public.availability (
  id            uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.experiences (id) on delete cascade,
  starts_at     timestamptz not null,
  capacity      smallint not null check (capacity between 1 and 200),
  seats_booked  smallint not null default 0 check (seats_booked >= 0),
  status        public.slot_status not null default 'open',
  created_at    timestamptz not null default now(),
  unique (experience_id, starts_at),
  -- The last line of defence against overbooking: no code path can exceed capacity.
  check (seats_booked <= capacity)
);

create table public.bookings (
  id              uuid primary key default gen_random_uuid(),
  reference       text not null unique default 'LTE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  user_id         uuid references public.profiles (id) on delete set null,
  experience_id   uuid not null references public.experiences (id) on delete restrict,
  provider_id     uuid not null references public.providers (id) on delete restrict,
  availability_id uuid not null references public.availability (id) on delete restrict,
  booking_date    date not null,
  starts_at       timestamptz not null,
  participants    smallint not null check (participants between 1 and 100),
  unit_price_jod  numeric(10, 2) not null check (unit_price_jod >= 0),
  total_jod       numeric(10, 2) not null,
  contact_phone   text check (contact_phone ~ '^\+?[0-9 ()-]{7,20}$'),
  notes           text not null default '' check (char_length(notes) <= 500),
  reef_pledge     boolean not null default false,
  status          public.booking_status not null,
  cancelled_by    text check (cancelled_by in ('user', 'provider', 'admin')),
  idempotency_key uuid not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, idempotency_key),
  check (total_jod = unit_price_jod * participants)
);

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null unique references public.bookings (id) on delete cascade,
  amount_jod   numeric(10, 2) not null check (amount_jod >= 0),
  gateway      text not null default 'demo',
  external_ref text unique,
  status       public.payment_status not null default 'unpaid',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table private.payment_events (
  event_id    text primary key,
  booking_ref text not null,
  payload     jsonb not null,
  received_at timestamptz not null default now()
);

create table public.reviews (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid unique references public.bookings (id) on delete set null,
  user_id       uuid references public.profiles (id) on delete set null,
  experience_id uuid not null references public.experiences (id) on delete cascade,
  author_name   text not null check (char_length(author_name) between 1 and 80),
  rating        smallint not null check (rating between 1 and 5),
  -- "How well did the crew protect the reef?" Asked for marine experiences only.
  reef_rating   smallint check (reef_rating between 1 and 5),
  comment       text not null default '' check (char_length(comment) <= 1000),
  status        public.moderation_status not null default 'pending',
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now()
);

create table public.favorites (
  user_id       uuid not null references public.profiles (id) on delete cascade,
  experience_id uuid not null references public.experiences (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (user_id, experience_id)
);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       text not null check (type ~ '^[a-z_]{3,40}$'),
  data       jsonb not null default '{}',
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create table public.environmental_activities (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_ar          text not null,
  title_en          text not null,
  description_ar    text not null,
  description_en    text not null,
  location_ar       text not null,
  location_en       text not null,
  requirements_ar   text[] not null default '{}',
  requirements_en   text[] not null default '{}',
  needs_certificate boolean not null default false,
  starts_at         timestamptz not null,
  capacity          smallint not null check (capacity between 1 and 500),
  joined_count      smallint not null default 0 check (joined_count >= 0),
  is_open           boolean not null default true,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now(),
  check (joined_count <= capacity)
);

create table public.environmental_participants (
  activity_id uuid not null references public.environmental_activities (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (activity_id, user_id)
);

create table public.reef_pledges (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.reef_reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles (id) on delete set null,
  type        public.reef_report_type not null,
  description text not null check (char_length(description) between 10 and 1500),
  place       text not null check (char_length(place) between 2 and 160),
  seen_on     date not null check (seen_on >= date '2026-01-01'),
  depth_m     smallint check (depth_m between 0 and 60),
  photo_path  text check (char_length(photo_path) <= 200),
  status      public.report_status not null default 'new',
  admin_note  text check (char_length(admin_note) <= 500),
  created_at  timestamptz not null default now()
);

create table public.content_reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles (id) on delete set null,
  target_type text not null check (target_type in ('experience', 'review')),
  target_id   uuid not null,
  reason      text not null check (reason in ('inaccurate', 'unsafe', 'harms_reef', 'offensive', 'spam', 'other')),
  details     text not null default '' check (char_length(details) <= 1000),
  status      public.report_status not null default 'new',
  created_at  timestamptz not null default now(),
  unique (user_id, target_type, target_id)
);

create table public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 80),
  email      text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  message    text not null check (char_length(message) between 10 and 2000),
  status     public.report_status not null default 'new',
  created_at timestamptz not null default now()
);

create table public.currency_rates (
  code          text primary key check (code ~ '^[A-Z]{3}$'),
  units_per_jod numeric(12, 5) not null check (units_per_jod > 0),
  note          text not null default '',
  updated_at    timestamptz not null default now()
);

create table public.site_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  target_type text,
  target_id   text,
  meta        jsonb not null default '{}',
  created_at  timestamptz not null default now()
);

-- Server-side protection state. Shared by every API instance, so scaling out does not weaken it.
create unlogged table private.rate_limits (
  bucket       text not null,
  key          text not null,
  window_start timestamptz not null,
  hits         integer not null default 1,
  primary key (bucket, key, window_start)
);

create table private.login_guard (
  scope        text not null check (scope in ('pair', 'account')),
  key          text not null,
  fails        integer not null default 0,
  level        integer not null default 0,
  locked_until timestamptz,
  last_fail    timestamptz not null default now(),
  primary key (scope, key)
);

create table private.known_logins (
  pair_key  text primary key,
  last_seen timestamptz not null default now()
);

create table private.auth_events (
  id         bigint generated always as identity primary key,
  event      text not null,
  email_hash text,
  ip_hash    text,
  created_at timestamptz not null default now()
);

create table private.gateway (
  id          boolean primary key default true check (id),
  secret_hash text not null
);
