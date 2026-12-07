-- Helper SQL for promoting an existing Supabase Auth user to ECLAT Admin
-- Usage: Replace 'admin@eclatengineering.com' with your Supabase Auth user email and run in Supabase SQL Editor.

insert into public.users (id, email, full_name, role)
select
  au.id,
  au.email,
  coalesce(au.raw_user_meta_data ->> 'full_name', 'ECLAT Match Admin'),
  'admin'
from auth.users au
where lower(au.email) = lower('admin@eclatengineering.com')
on conflict (id) do update
  set role = 'admin',
      email = excluded.email;
