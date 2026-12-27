-- Makes ONE existing, email-verified account the first administrator.
-- 1) Create the account on the website like any visitor and confirm its email.
-- 2) Replace the address below, then run this in the Supabase SQL editor (only the project owner can open it).
-- It stops if an administrator already exists: later ones are added from Administration > Users.
do $$
declare
  admin_email text := 'REPLACE-WITH-YOUR-EMAIL';
  target uuid;
begin
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'An administrator already exists. Use the admin page instead.';
  end if;
  select id into target from auth.users where email = lower(admin_email) and email_confirmed_at is not null;
  if target is null then
    raise exception 'No verified account uses that email address.';
  end if;
  update public.profiles set role = 'admin' where id = target;
  insert into public.audit_log (actor_id, action, target_type, target_id, meta)
  values (target, 'admin.first', 'user', target::text, '{}');
end $$;
