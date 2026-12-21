-- Who sees and changes each row (specs/rnf-05-aislamiento.md). Closed by default: a table has no grants, and with RLS and
-- no policy it shows nothing. Each table opens here only as much as it needs.

alter table public.residentials enable row level security;
alter table public.sections enable row level security;
alter table public.subdivisions enable row level security;
alter table public.units enable row level security;
alter table public.audit_entries enable row level security;
alter table public.accounts enable row level security;
alter table public.admin_scopes enable row level security;
alter table public.rulebooks enable row level security;
alter table public.rule_articles enable row level security;
alter table public.rule_chunks enable row level security;
alter table public.assistant_threads enable row level security;

-- ---------------------------------------------------------------- The audit log is write-only (RNF-04)

-- The trigger also stops roles that bypass RLS.
create function public.reject_audit_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_entries is append-only' using errcode = 'insufficient_privilege';
end;
$$;

create trigger audit_entries_append_only
  before update or delete on public.audit_entries
  for each row execute function public.reject_audit_change();

-- ---------------------------------------------------------------- What the app can do at all

-- A policy says which rows; a grant says which operations exist at all. Nobody deletes (A-05).
grant select on public.residentials, public.sections, public.subdivisions, public.units,
  public.accounts, public.admin_scopes, public.audit_entries to condominia_app;
grant insert on public.subdivisions, public.units, public.accounts, public.audit_entries to condominia_app;
grant update on public.accounts to condominia_app;

-- An article always starts pending at version 1, and never changes rulebook. Nobody deletes rulebooks or articles.
-- Chunks are the exception to RNF-05 A-05: they derive from the article, and an old one must not be found (R-16).
grant select on public.rulebooks, public.rule_articles, public.rule_chunks to condominia_app;
grant insert (id, subdivision_id, name, normalized_name) on public.rulebooks to condominia_app;
grant insert (id, rulebook_id, subdivision_id, title, normalized_title, body) on public.rule_articles to condominia_app;
grant update (title, normalized_title, body, version, status) on public.rule_articles to condominia_app;
grant insert, delete on public.rule_chunks to condominia_app;

-- The id is never chosen by whoever asks, a conversation never changes owner, and the app never deletes one.
grant select, insert (owner_id), update (last_asked_at) on public.assistant_threads to condominia_app;

-- ---------------------------------------------------------------- Who is asking

-- These functions are SECURITY DEFINER: they read the tables without RLS. Otherwise a policy on accounts that
-- reads accounts would call itself forever. They only answer about the current user.
create schema private;
grant usage on schema private to condominia_app;

-- Who is asking: asUser says it at the start of each transaction, and it is forgotten when the transaction ends.
-- Nobody, if nobody said it.
create function private.user_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$;

-- What an admin manages. A scope covers everything below it (HU-01 R-14).
create function private.managed_sections() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.sections s
  join public.admin_scopes a on a.section_id = s.id or a.residential_id = s.residential_id
  where a.user_id = private.user_id();
$$;

create function private.managed_subdivisions() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select d.id from public.subdivisions d where d.section_id in (select private.managed_sections())
  union
  select a.subdivision_id from public.admin_scopes a where a.user_id = private.user_id() and a.subdivision_id is not null;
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
  select unit_id from public.accounts where id = private.user_id() and status = 'active';
$$;

create function private.guarded_section() returns uuid
language sql stable security definer set search_path = '' as $$
  select section_id from public.accounts where id = private.user_id() and status = 'active';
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
  select a.residential_id from public.admin_scopes a where a.user_id = private.user_id() and a.residential_id is not null;
$$;

-- Acceso · L-03: a deactivated person sees no rows, but the app has to be able to tell them why.
create function private.own_account() returns table (role text, status text)
language sql stable security definer set search_path = '' as $$
  select a.role, a.status from public.accounts a where a.id = private.user_id();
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

-- Rules (HU-12 R-02, R-07).

create policy "read: of a visible subdivision" on public.rulebooks for select to condominia_app
  using (subdivision_id in (select private.visible_subdivisions()));

create policy "create: in a managed subdivision" on public.rulebooks for insert to condominia_app
  with check (subdivision_id in (select private.managed_subdivisions()));

create policy "read: of a visible subdivision" on public.rule_articles for select to condominia_app
  using (subdivision_id in (select private.visible_subdivisions()));

create policy "create: in a managed subdivision" on public.rule_articles for insert to condominia_app
  with check (subdivision_id in (select private.managed_subdivisions()));

-- `using` looks at the article as it was: once withdrawn, it does not change again (R-18).
create policy "change: in a managed subdivision, unless withdrawn" on public.rule_articles for update to condominia_app
  using (status <> 'withdrawn' and subdivision_id in (select private.managed_subdivisions()))
  with check (subdivision_id in (select private.managed_subdivisions()));

create policy "read: of a visible subdivision" on public.rule_chunks for select to condominia_app
  using (subdivision_id in (select private.visible_subdivisions()));

create policy "create: in a managed subdivision" on public.rule_chunks for insert to condominia_app
  with check (subdivision_id in (select private.managed_subdivisions()));

create policy "delete: in a managed subdivision" on public.rule_chunks for delete to condominia_app
  using (subdivision_id in (select private.managed_subdivisions()));

-- Conversations (B-15).

create policy "read: own" on public.assistant_threads for select to condominia_app
  using (owner_id = private.user_id());

create policy "start: own" on public.assistant_threads for insert to condominia_app
  with check (owner_id = private.user_id());

create policy "ask: in its own" on public.assistant_threads for update to condominia_app
  using (owner_id = private.user_id())
  with check (owner_id = private.user_id());

-- ---------------------------------------------------------------- Sessions (ADR-0026)

-- The server checks passwords and keeps sessions with its own connection, before there is a user to act for.
-- condominia_app gets nothing here: no query on behalf of a user reads a password or a session.
grant usage on schema auth to condominia_server;
grant select on auth.users, auth.credentials to condominia_server;
grant select, insert, update, delete on auth.sessions, auth.verifications, auth.rate_limits to condominia_server;
