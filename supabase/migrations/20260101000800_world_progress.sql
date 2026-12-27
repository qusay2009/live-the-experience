-- Progress in the virtual world: stages, points and badges. One small record per member, readable and writable by that member only.
-- It is play, not money: nothing on the platform (prices, bookings, permissions) reads this table.
create table public.world_progress (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  save       jsonb not null check (jsonb_typeof(save) = 'object' and pg_column_size(save) < 8192),
  updated_at timestamptz not null default now()
);
alter table public.world_progress enable row level security;
revoke all on public.world_progress from anon, authenticated;
grant select on public.world_progress to authenticated;
create policy world_progress_read on public.world_progress for select to authenticated using (user_id = (select auth.uid()));

-- The only way to write: always the caller's own row.
create function public.save_world(p_save jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if p_save is null or jsonb_typeof(p_save) <> 'object' or length(p_save::text) > 8000 then perform private.fail('INVALID_INPUT'); end if;
  insert into public.world_progress (user_id, save) values (auth.uid(), p_save)
  on conflict (user_id) do update set save = excluded.save, updated_at = now();
end $$;
revoke execute on function public.save_world(jsonb) from public, anon;
grant execute on function public.save_world(jsonb) to authenticated;
