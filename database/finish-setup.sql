-- Run once in Supabase Dashboard -> SQL Editor (project: hkzqtxezxytmlkdrpfiz)
-- Adds the remaining helper functions that include DELETE statements (which automated MCP calls cannot confirm),
-- plus enables pg_cron hourly maintenance and daily demo slot refresh.

create or replace function public.join_activity(p_id uuid, p_join boolean) returns int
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

create or replace function public.delete_slot(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare s public.availability;
begin
  perform private.require_provider();
  select * into s from public.availability where id = p_id for update;
  if not found or not private.owns_experience(s.experience_id) then perform private.fail('NOT_FOUND'); end if;
  if exists (select 1 from public.bookings where availability_id = p_id) then
    update public.availability set status = 'closed' where id = p_id;
    return 'closed';
  end if;
  delete from public.availability where id = p_id;
  return 'deleted';
end $$;

create or replace function public.admin_set_user(p_id uuid, p_role text, p_suspended boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_admin(); old public.profiles;
begin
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

create or replace function public.gw_login_result(p_secret text, p_email text, p_ip text, p_ok boolean) returns int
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

create or replace function private.maintenance() returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.bookings set status = 'completed' where status = 'confirmed' and starts_at < now() - interval '12 hours';
  delete from private.rate_limits  where window_start < now() - interval '1 day';
  delete from private.login_guard  where last_fail < now() - interval '2 days';
  delete from private.known_logins where last_seen < now() - interval '90 days';
  delete from private.auth_events  where created_at < now() - interval '180 days';
end $$;

create or replace function private.cleanup_old_records() returns jsonb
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

revoke execute on function public.join_activity(uuid, boolean), public.delete_slot(uuid), public.admin_set_user(uuid, text, boolean) from public, anon;
grant execute on function public.join_activity(uuid, boolean), public.delete_slot(uuid), public.admin_set_user(uuid, text, boolean) to authenticated;
revoke execute on function public.gw_login_result(text, text, text, boolean) from public;
grant execute on function public.gw_login_result(text, text, text, boolean) to anon, authenticated;
revoke execute on function private.maintenance(), private.cleanup_old_records() from public, anon, authenticated;

-- Optional defense-in-depth: enable RLS on internal private.* tables (accessed only via SECURITY DEFINER functions)
alter table private.payment_events enable row level security;
alter table private.rate_limits    enable row level security;
alter table private.login_guard    enable row level security;
alter table private.known_logins   enable row level security;
alter table private.auth_events    enable row level security;
alter table private.gateway        enable row level security;

-- Schedule hourly maintenance & daily demo slots refresh
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('lte-maintenance', '17 * * * *', 'select private.maintenance()');
  perform cron.schedule('lte-demo-slots', '40 1 * * *', 'select private.refresh_demo_slots()');
exception when others then
  raise notice 'pg_cron is not available (%).', sqlerrm;
end $$;
