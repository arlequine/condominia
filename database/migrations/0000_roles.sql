-- Before the tables: pgvector, which one of them uses, and the two roles of the app (specs/rnf-05-aislamiento.md).
-- Roles belong to the whole server, not to this database: they may exist already.
create extension if not exists vector;

do $$
begin
  -- What a query acts as, on behalf of a user (src/postgres/database.ts). It obeys RLS.
  if not exists (select from pg_roles where rolname = 'condominia_app') then
    create role condominia_app nologin nobypassrls;
  end if;
  -- What the server connects with. On its own it can do nothing with the data of the app: it has to become
  -- condominia_app, and that needs a user. Its password is not here: it is set on each server.
  if not exists (select from pg_roles where rolname = 'condominia_server') then
    create role condominia_server login nobypassrls;
  end if;
end;
$$;
grant condominia_app to condominia_server with inherit false, set true;
