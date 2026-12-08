-- Acceso · L-03: a deactivated person sees no rows, but the app has to be able to tell them why.
create function private.own_account() returns table (role text, status text)
language sql stable security definer set search_path = '' as $$
  select a.role, a.status from public.accounts a where a.id = auth.uid();
$$;
revoke execute on function private.own_account() from public;
grant execute on function private.own_account() to condominia_app;
