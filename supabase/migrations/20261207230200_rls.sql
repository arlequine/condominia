-- RNF-05 · Who sees and changes each row (specs/rnf-05-aislamiento.md).

-- The app queries with this role on behalf of a user (src/postgres/database.ts). It is not Supabase's
-- `authenticated` on purpose: that one is reachable from the browser through the public API, where a write
-- would skip the domain's validation and audit (A-07).
do $$
begin
  if not exists (select from pg_roles where rolname = 'condominia_app') then
    create role condominia_app nologin nobypassrls;
  end if;
end;
$$;
grant condominia_app to postgres;

-- A policy says which rows; a grant says which operations exist at all. Nobody deletes (A-05).
grant select on public.residentials, public.sections, public.subdivisions, public.units,
  public.accounts, public.admin_scopes, public.audit_entries to condominia_app;
grant insert on public.subdivisions, public.units, public.accounts, public.audit_entries to condominia_app;
grant update on public.accounts to condominia_app;

-- ---------------------------------------------------------------- Who is asking

-- These functions are SECURITY DEFINER: they read the tables without RLS. Otherwise a policy on accounts that
-- reads accounts would call itself forever. They only answer about the current user, and live outside the
-- schemas the public API exposes.
create schema private;
grant usage on schema private to condominia_app;

create function private.user_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select auth.uid();
$$;

-- What an admin manages. A scope covers everything below it (HU-01 R-14).
create function private.managed_sections() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.sections s
  join public.admin_scopes a on a.section_id = s.id or a.residential_id = s.residential_id
  where a.user_id = auth.uid();
$$;

create function private.managed_subdivisions() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select d.id from public.subdivisions d where d.section_id in (select private.managed_sections())
  union
  select a.subdivision_id from public.admin_scopes a where a.user_id = auth.uid() and a.subdivision_id is not null;
$$;

create function private.managed_units() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select u.id from public.units u where u.subdivision_id in (select private.managed_subdivisions());
$$;

-- Residents by their subdivision; guards, only by their section (HU-02 R-01, R-02).
create function private.managed_accounts() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.accounts c
  where c.unit_id in (select private.managed_units()) or c.section_id in (select private.managed_sections());
$$;

-- The unit of an active resident and the section of an active guard. Other statuses have nothing (HU-02 R-11).
create function private.own_unit() returns uuid
language sql stable security definer set search_path = '' as $$
  select unit_id from public.accounts where id = auth.uid() and status = 'active';
$$;

create function private.guarded_section() returns uuid
language sql stable security definer set search_path = '' as $$
  select section_id from public.accounts where id = auth.uid() and status = 'active';
$$;

-- Everyone also sees where their things are, upwards.
create function private.visible_subdivisions() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select private.managed_subdivisions()
  union
  select d.id from public.subdivisions d where d.section_id = private.guarded_section()
  union
  select u.subdivision_id from public.units u where u.id = private.own_unit();
$$;

create function private.visible_sections() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select private.managed_sections()
  union
  select s.id from public.sections s where s.id = private.guarded_section()
  union
  select d.section_id from public.subdivisions d where d.id in (select private.visible_subdivisions());
$$;

create function private.visible_residentials() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.residential_id from public.sections s where s.id in (select private.visible_sections())
  union
  select a.residential_id from public.admin_scopes a where a.user_id = auth.uid() and a.residential_id is not null;
$$;

-- PostgreSQL lets everyone execute a new function.
revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to condominia_app;

-- ---------------------------------------------------------------- Policies
-- `in (select …())` runs each function once per query, not once per row.

create policy "read: where one's things are" on public.residentials for select to condominia_app
  using (id in (select private.visible_residentials()));

create policy "read: where one's things are" on public.sections for select to condominia_app
  using (id in (select private.visible_sections()));

create policy "read: managed, guarded or lived in" on public.subdivisions for select to condominia_app
  using (id in (select private.visible_subdivisions()));

create policy "create: in a managed section" on public.subdivisions for insert to condominia_app
  with check (section_id in (select private.managed_sections()));

-- A resident sees their subdivision but not its other units.
create policy "read: managed, guarded or own" on public.units for select to condominia_app
  using (
    subdivision_id in (select private.managed_subdivisions())
    or subdivision_id in (select d.id from public.subdivisions d where d.section_id = (select private.guarded_section()))
    or id = (select private.own_unit())
  );

create policy "create: in a managed subdivision" on public.units for insert to condominia_app
  with check (subdivision_id in (select private.managed_subdivisions()));

create policy "read: managed, or one's own while active" on public.accounts for select to condominia_app
  using (
    unit_id in (select private.managed_units())
    or section_id in (select private.managed_sections())
    or (id = (select private.user_id()) and status = 'active')
  );

create policy "create: assigned to something managed" on public.accounts for insert to condominia_app
  with check (unit_id in (select private.managed_units()) or section_id in (select private.managed_sections()));

-- `using` looks at the row as it was and `with check` as it would be: it cannot leave the scope either.
create policy "change: managed before and after" on public.accounts for update to condominia_app
  using (unit_id in (select private.managed_units()) or section_id in (select private.managed_sections()))
  with check (unit_id in (select private.managed_units()) or section_id in (select private.managed_sections()));

create policy "read: one's own" on public.admin_scopes for select to condominia_app
  using (user_id = (select private.user_id()));

create policy "read: about something managed" on public.audit_entries for select to condominia_app
  using (
    section_id in (select private.managed_sections())
    or subdivision_id in (select private.managed_subdivisions())
    or account_id in (select private.managed_accounts())
  );

-- Everything the entry names is managed; a CHECK of the table makes sure it names something (A-06).
create policy "create: in one's own name, about something managed" on public.audit_entries for insert to condominia_app
  with check (
    actor_id = (select private.user_id())
    and (section_id is null or section_id in (select private.managed_sections()))
    and (subdivision_id is null or subdivision_id in (select private.managed_subdivisions()))
    and (account_id is null or account_id in (select private.managed_accounts()))
  );
