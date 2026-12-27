-- The host area: who booked, who is coming, who has arrived. A host reaches guests only through the functions below,
-- which check ownership, hand out as little as possible, and record who looked.
alter table public.bookings add column checked_in_at timestamptz;

------------------------------------------------------------------ two-step verification
-- True unless the account has two-step verification and this session has not passed it yet.
create function private.second_step_done() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified');
$$;
-- Host and administrator powers both rest on these two functions, in every policy and every function.
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and not is_suspended) and private.second_step_done();
$$;
create or replace function private.my_provider_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.providers p join public.profiles u on u.id = p.owner_id
  where p.owner_id = (select auth.uid()) and p.status = 'approved' and not u.is_suspended and private.second_step_done();
$$;
create or replace function public.provider_private(p_status text default null) returns setof public.providers
language sql stable security definer set search_path = '' as $$
  select * from public.providers
  where (private.is_admin() and p_status is not null and (p_status = 'all' or status::text = p_status))
     or (p_status is null and owner_id = (select auth.uid()) and private.second_step_done())
  order by created_at desc limit 200;
$$;
create function public.second_step() returns text
language sql stable security definer set search_path = '' as $$
  select case when not private.second_step_done() then 'needed'
    when exists (select 1 from auth.mfa_factors where user_id = (select auth.uid()) and status = 'verified') then 'on' else 'off' end;
$$;

------------------------------------------------------------------ guests are no longer readable straight from the table
drop policy bookings_read on public.bookings;
create policy bookings_read on public.bookings for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create index bookings_provider_start on public.bookings (provider_id, starts_at desc);

-- A stolen session should not be able to empty the guest list quickly.
create function private.host_view(uid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.hit('host-view', uid::text, 150, 3600) then perform private.fail('RATE_LIMITED'); end if;
end $$;

-- The list: names and numbers of people, never phone numbers or notes.
drop function public.provider_bookings(text, int, text);
create function public.provider_bookings(p_status text default null, p_page int default 1, p_ref text default null, p_when text default null, p_experience uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pid uuid := private.require_provider(); page int := greatest(coalesce(p_page, 1), 1);
begin
  return (with m as (
      select b.*, e.title_ar, e.title_en, u.full_name, pay.status as payment_status
      from public.bookings b join public.experiences e on e.id = b.experience_id
      left join public.profiles u on u.id = b.user_id left join public.payments pay on pay.booking_id = b.id
      where b.provider_id = pid and (p_status is null or b.status::text = p_status) and (p_ref is null or b.reference = upper(p_ref))
        and (p_experience is null or b.experience_id = p_experience)
        and (p_when is null or (p_when = 'upcoming' and b.starts_at > now()) or (p_when = 'past' and b.starts_at <= now())))
    select jsonb_build_object('total', (select count(*) from m), 'page', page, 'size', 20, 'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'reference', reference, 'title_ar', title_ar, 'title_en', title_en,
        'customer', full_name, 'participants', participants, 'total_jod', total_jod, 'starts_at', starts_at, 'created_at', created_at,
        'status', status, 'payment_status', payment_status, 'checked_in_at', checked_in_at, 'has_notes', notes <> '')
        order by case when p_when = 'upcoming' then starts_at end asc, starts_at desc, id)
      from (select * from m order by case when p_when = 'upcoming' then starts_at end asc, starts_at desc, id limit 20 offset (page - 1) * 20) x), '[]')));
end $$;

-- One booking with contact details. They disappear when no longer needed: on cancellation, or 7 days after the experience.
create function public.provider_booking(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pid uuid := private.require_provider(); b public.bookings; e public.experiences; open boolean;
begin
  perform private.host_view(auth.uid());
  select * into b from public.bookings where id = p_id and provider_id = pid;
  if not found then perform private.fail('NOT_FOUND'); end if;
  select * into e from public.experiences where id = b.experience_id;
  open := b.status <> 'cancelled' and b.starts_at > now() - interval '7 days';
  perform private.audit('host.view_guest', 'booking', b.id::text);
  return jsonb_build_object('id', b.id, 'reference', b.reference, 'slot_id', b.availability_id, 'title_ar', e.title_ar, 'title_en', e.title_en, 'duration_min', e.duration_min,
    'customer', (select full_name from public.profiles where id = b.user_id), 'participants', b.participants, 'unit_price_jod', b.unit_price_jod, 'total_jod', b.total_jod,
    'starts_at', b.starts_at, 'created_at', b.created_at, 'status', b.status, 'cancelled_by', b.cancelled_by, 'checked_in_at', b.checked_in_at, 'reef_pledge', b.reef_pledge,
    'payment_status', (select status from public.payments where booking_id = b.id),
    'contact_open', open, 'phone', case when open then b.contact_phone end, 'notes', case when open then b.notes else '' end);
end $$;

-- Departures with their numbers, for the calendar. No personal data.
create function public.provider_departures(p_from date, p_days int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pid uuid := private.require_provider(); a timestamptz := p_from::timestamp at time zone 'Asia/Amman'; z timestamptz;
begin
  z := (p_from + least(greatest(p_days, 1), 31))::timestamp at time zone 'Asia/Amman';
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title_ar', e.title_ar, 'title_en', e.title_en, 'starts_at', s.starts_at, 'duration_min', e.duration_min,
      'capacity', s.capacity, 'booked', s.seats_booked, 'status', s.status, 'pending', c.pending, 'arrived', c.arrived) order by s.starts_at, s.id)
    from public.availability s join public.experiences e on e.id = s.experience_id
    cross join lateral (select coalesce(sum(b.participants) filter (where b.status = 'pending'), 0) pending, coalesce(sum(b.participants) filter (where b.checked_in_at is not null and b.status <> 'cancelled'), 0) arrived
      from public.bookings b where b.availability_id = s.id) c
    where e.provider_id = pid and s.starts_at >= a and s.starts_at < z), '[]');
end $$;

-- The guest list of one departure.
create function public.provider_departure(p_slot uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pid uuid := private.require_provider(); s public.availability; e public.experiences;
begin
  perform private.host_view(auth.uid());
  select * into s from public.availability where id = p_slot;
  select * into e from public.experiences where id = s.experience_id and provider_id = pid;
  if e.id is null then perform private.fail('NOT_FOUND'); end if;
  perform private.audit('host.view_departure', 'availability', s.id::text);
  return jsonb_build_object('id', s.id, 'title_ar', e.title_ar, 'title_en', e.title_en, 'location_ar', e.location_ar, 'location_en', e.location_en, 'starts_at', s.starts_at,
    'duration_min', e.duration_min, 'capacity', s.capacity, 'booked', s.seats_booked, 'status', s.status, 'guests', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'reference', b.reference, 'customer', u.full_name, 'participants', b.participants, 'status', b.status, 'payment_status', p.status,
        'checked_in_at', b.checked_in_at, 'has_notes', b.notes <> '' and s.starts_at > now() - interval '7 days') order by u.full_name, b.id)
      from public.bookings b left join public.profiles u on u.id = b.user_id left join public.payments p on p.booking_id = b.id
      where b.availability_id = s.id and b.provider_id = pid and b.status <> 'cancelled'), '[]'));
end $$;

create function public.provider_check_in(p_id uuid, p_arrived boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare pid uuid := private.require_provider(); b public.bookings;
begin
  select * into b from public.bookings where id = p_id and provider_id = pid for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if b.status <> 'confirmed' then perform private.fail('INVALID_STATE'); end if;
  if now() not between b.starts_at - interval '6 hours' and b.starts_at + interval '24 hours' then perform private.fail('CHECK_IN_CLOSED'); end if;
  update public.bookings set checked_in_at = case when p_arrived then coalesce(checked_in_at, now()) end where id = p_id;
  perform private.audit(case when p_arrived then 'host.check_in' else 'host.check_in_undo' end, 'booking', p_id::text);
end $$;

-- A host's own trail, so they can notice a visit that was not theirs.
create function public.provider_activity() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pid uuid := private.require_provider();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'at', a.created_at, 'reference', b.reference) order by a.id desc)
    from (select * from public.audit_log where actor_id = auth.uid() and (action like 'host.%' or action like 'booking.%' or action like 'experience.%' or action like 'mfa.%') order by id desc limit 40) a
    left join public.bookings b on a.target_type = 'booking' and b.id::text = a.target_id and b.provider_id = pid), '[]');
end $$;
create function public.log_second_step(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.require_user(); perform private.audit(case when p_on then 'mfa.on' else 'mfa.off' end, 'profile', auth.uid()::text); end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.second_step_done() to authenticated, anon;
revoke execute on function public.second_step(), public.log_second_step(boolean), public.provider_bookings(text, int, text, text, uuid), public.provider_booking(uuid), public.provider_departures(date, int),
  public.provider_departure(uuid), public.provider_check_in(uuid, boolean), public.provider_activity() from public, anon;
grant execute on function public.second_step(), public.log_second_step(boolean), public.provider_bookings(text, int, text, text, uuid), public.provider_booking(uuid), public.provider_departures(date, int),
  public.provider_departure(uuid), public.provider_check_in(uuid, boolean), public.provider_activity() to authenticated;
