-- Helper SQL for promoting an existing Supabase Auth user to ECLAT Admin
-- Usage: Run in Supabase SQL Editor after signing up chinnapearbathula@gmail.com via /admin/login or Supabase Auth.

insert into public.users (id, email, full_name, role)
select
  au.id,
  au.email,
  coalesce(au.raw_user_meta_data ->> 'full_name', 'ECLAT Match Admin'),
  'admin'
from auth.users au
where lower(au.email) = lower('chinnapearbathula@gmail.com')
on conflict (id) do update
  set role = 'admin',
      email = excluded.email;
