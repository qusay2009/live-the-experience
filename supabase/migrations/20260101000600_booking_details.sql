-- What a price covers, what to bring, and looking up one booking from its ticket.
alter table public.experiences
  add column includes_ar text[] not null default '{}' check (cardinality(includes_ar) <= 12),
  add column includes_en text[] not null default '{}' check (cardinality(includes_en) <= 12),
  add column bring_ar    text[] not null default '{}' check (cardinality(bring_ar) <= 12),
  add column bring_en    text[] not null default '{}' check (cardinality(bring_en) <= 12);
grant insert (includes_ar, includes_en, bring_ar, bring_en) on public.experiences to authenticated;
grant update (includes_ar, includes_en, bring_ar, bring_en) on public.experiences to authenticated;

-- Same list as before, plus an exact ticket reference. A host still sees only bookings on their own experiences.
drop function public.provider_bookings(text, int);
create function public.provider_bookings(p_status text default null, p_page int default 1, p_ref text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pid uuid := private.require_provider(); page int := greatest(coalesce(p_page, 1), 1);
begin
  return (with m as (
      select b.*, e.title_ar, e.title_en, u.full_name, pay.status as payment_status
      from public.bookings b join public.experiences e on e.id = b.experience_id
      left join public.profiles u on u.id = b.user_id left join public.payments pay on pay.booking_id = b.id
      where b.provider_id = pid and (p_status is null or b.status::text = p_status) and (p_ref is null or b.reference = upper(p_ref)))
    select jsonb_build_object('total', (select count(*) from m), 'page', page, 'size', 20, 'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'reference', reference, 'title_ar', title_ar, 'title_en', title_en,
        'customer', full_name, 'phone', contact_phone, 'notes', notes, 'participants', participants, 'total_jod', total_jod,
        'starts_at', starts_at, 'status', status, 'payment_status', payment_status))
      from (select * from m order by starts_at desc, id limit 20 offset (page - 1) * 20) x), '[]')));
end $$;
revoke execute on function public.provider_bookings(text, int, text) from public, anon;
grant execute on function public.provider_bookings(text, int, text) to authenticated;
