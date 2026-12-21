-- Data isolation: specs/rnf-05-aislamiento.md, one block per scenario. Run with: pnpm run test:db
begin;
create schema tap; -- apart, so that what is ours is all there is in public
create extension pgtap with schema tap;
set local search_path = public, tap;
select plan(68);

-- ---------------------------------------------------------------- Helpers

-- From here to the end of the (sub)transaction, queries run as the app does it for this user. Null: no session.
create function pg_temp.login(who uuid) returns void language plpgsql as $$
begin
  perform set_config('app.user_id', coalesce(who::text, ''), true);
  perform set_config('role', 'condominia_app', true);
end $$;

-- What this user gets from a table with no filter at all, as a sorted list of names.
create function pg_temp.sees(who uuid, tbl text) returns text language plpgsql as $$
declare
  col text := case tbl when 'units' then 'label' when 'accounts' then 'email' when 'admin_scopes' then 'user_id::text'
                       when 'audit_entries' then 'details ->> ''t''' else 'name' end;
  seen text;
begin
  perform pg_temp.login(who);
  execute format('select string_agg(%s, '' '' order by %s) from public.%I', col, col, tbl) into seen;
  perform set_config('role', 'none', true);
  return coalesce(seen, '-');
end $$;

-- Every table at once, for who sees very little.
create function pg_temp.sees_all(who uuid) returns text language sql as $$
  select string_agg(pg_temp.sees(who, t), ' | ' order by n)
  from unnest(array['residentials','sections','subdivisions','units','accounts','admin_scopes','audit_entries']) with ordinality as x(t, n)
$$;

-- Rows a write affects, or its error code. It is always undone.
create function pg_temp.tries(who uuid, statement text) returns text language plpgsql as $$
declare n int;
begin
  perform pg_temp.login(who);
  execute statement;
  get diagnostics n = row_count;
  raise exception sqlstate 'UNDO0' using message = n::text;
exception
  when sqlstate 'UNDO0' then return sqlerrm;
  when others then return sqlstate;
end $$;

-- Readable fixed ids: 'norte' -> always the same uuid.
create function pg_temp.id(name text) returns uuid language sql immutable as $$ select md5(name)::uuid $$;

-- ---------------------------------------------------------------- Data

insert into public.residentials (id, name) values (pg_temp.id('uno'), 'Uno'), (pg_temp.id('dos'), 'Dos');
insert into public.sections (id, residential_id, name, normalized_name)
  select pg_temp.id(lower(s)), pg_temp.id(r), s, upper(s) from (values ('Norte','uno'), ('Sur','uno'), ('Este','dos')) v(s, r);
insert into public.subdivisions (id, section_id, name, normalized_name)
  select pg_temp.id(lower(d)), pg_temp.id(s), d, upper(d)
  from (values ('Robles','norte'), ('Lomas','norte'), ('Sauces','sur'), ('Cedros','este')) v(d, s);
insert into public.units (id, subdivision_id, label, normalized_label)
  select pg_temp.id(u), pg_temp.id(d), u, u
  from (values ('R1','robles'), ('R2','robles'), ('L1','lomas'), ('S1','sauces'), ('C1','cedros')) v(u, d);
insert into public.accounts (id, email, role, unit_id, section_id, status, code_hash, code_expires_at)
  select pg_temp.id(e), e, case when u is null then 'guard' else 'resident' end, pg_temp.id(u), pg_temp.id(s), st,
         case st when 'invited' then 'hash' end, case st when 'invited' then now() end
  from (values ('ana','R1',null,'active'), ('beto','R2',null,'active'), ('eva','R1',null,'invited'), ('dan','R1',null,'deactivated'),
               ('luz','L1',null,'active'), ('sol','S1',null,'active'), ('cira','C1',null,'active'),
               ('gus',null,'norte','active'), ('gil',null,'norte','deactivated'), ('gabo',null,'este','active')) v(e, u, s, st);
insert into auth.users (id, email) select pg_temp.id(a), a from unnest(array['admin-uno','admin-dos','admin-norte','admin-robles']) a;
insert into public.admin_scopes (user_id, residential_id, section_id, subdivision_id) values
  (pg_temp.id('admin-uno'), pg_temp.id('uno'), null, null), (pg_temp.id('admin-dos'), pg_temp.id('dos'), null, null),
  (pg_temp.id('admin-norte'), null, pg_temp.id('norte'), null), (pg_temp.id('admin-robles'), null, null, pg_temp.id('robles'));
insert into public.audit_entries (actor_id, occurred_at, action, section_id, subdivision_id, account_id, details)
  select pg_temp.id('x'), now(), a, pg_temp.id(s), pg_temp.id(d), pg_temp.id(c), json_build_object('t', t)
  from (values ('SUBDIVISION_CREATED','norte','robles',null,'new-robles'), ('UNIT_BATCH_CREATED',null,'lomas',null,'units-lomas'),
               ('UNIT_BATCH_CREATED',null,'sauces',null,'units-sauces'), ('UNIT_BATCH_CREATED',null,'cedros',null,'units-cedros'),
               ('ACCOUNT_INVITED',null,null,'ana','inv-ana'), ('ACCOUNT_INVITED',null,null,'gus','inv-gus'),
               ('ACCOUNT_INVITED',null,null,'cira','inv-cira')) v(a, s, d, c, t);

-- ---------------------------------------------------------------- Scenarios

-- Escenario 1: quien no tiene acceso no ve nada
select is(pg_temp.sees_all(null), '- | - | - | - | - | - | -', 'E1: no session');
select is(pg_temp.sees_all(pg_temp.id('stranger')), '- | - | - | - | - | - | -', 'E1: no account');
select is(pg_temp.sees_all(pg_temp.id('eva')), '- | - | - | - | - | - | -', 'E1: invited resident');
select is(pg_temp.sees_all(pg_temp.id('dan')), '- | - | - | - | - | - | -', 'E1: deactivated resident');
select is(pg_temp.sees_all(pg_temp.id('gil')), '- | - | - | - | - | - | -', 'E1: deactivated guard');

-- …salvo el estado de su propia cuenta (A-01)
create function pg_temp.own_status(who uuid) returns text language plpgsql as $$
declare found text;
begin
  perform pg_temp.login(who);
  select string_agg(role || ' ' || status, ', ') into found from private.own_account();
  perform set_config('role', 'none', true);
  return coalesce(found, '-');
end $$;
select is(pg_temp.own_status(null), '-', 'E1: no session, no status');
select is(pg_temp.own_status(pg_temp.id('dan')), 'resident deactivated', 'E1: one knows their own status');
select is(pg_temp.own_status(pg_temp.id('admin-uno')), '-', 'E1: not even an admin gets the status of others');

-- Escenario 2: la administración de una residencial no ve otra
select is(pg_temp.sees(pg_temp.id('admin-uno'), 'residentials'), 'Uno', 'E2: residential');
select is(pg_temp.sees(pg_temp.id('admin-uno'), 'sections'), 'Norte Sur', 'E2: sections');
select is(pg_temp.sees(pg_temp.id('admin-uno'), 'subdivisions'), 'Lomas Robles Sauces', 'E2: subdivisions');
select is(pg_temp.sees(pg_temp.id('admin-uno'), 'units'), 'L1 R1 R2 S1', 'E2: units');
select is(pg_temp.sees(pg_temp.id('admin-uno'), 'accounts'), 'ana beto dan eva gil gus luz sol', 'E2: accounts, whatever their status');
select is(pg_temp.sees(pg_temp.id('admin-uno'), 'audit_entries'), 'inv-ana inv-gus new-robles units-lomas units-sauces', 'E2: audit');
select is(pg_temp.sees(pg_temp.id('admin-uno'), 'admin_scopes'), pg_temp.id('admin-uno')::text, 'E2: only their own scopes');
select is(pg_temp.sees_all(pg_temp.id('admin-dos')),
  'Dos | Este | Cedros | C1 | cira gabo | ' || pg_temp.id('admin-dos') || ' | inv-cira units-cedros', 'E2: the other residential, the other way round');

-- Escenario 3: un ámbito menor ve menos
select is(pg_temp.sees_all(pg_temp.id('admin-norte')),
  'Uno | Norte | Lomas Robles | L1 R1 R2 | ana beto dan eva gil gus luz | ' || pg_temp.id('admin-norte') || ' | inv-ana inv-gus new-robles units-lomas',
  'E3: a section admin sees their section');
select is(pg_temp.sees_all(pg_temp.id('admin-robles')),
  'Uno | Norte | Robles | R1 R2 | ana beto dan eva | ' || pg_temp.id('admin-robles') || ' | inv-ana new-robles',
  'E3: a subdivision admin sees their subdivision, without guards');

-- Escenario 4: un residente solo ve lo suyo
select is(pg_temp.sees_all(pg_temp.id('ana')), 'Uno | Norte | Robles | R1 | ana | - | -', 'E4: resident of Robles');
select is(pg_temp.sees_all(pg_temp.id('cira')), 'Dos | Este | Cedros | C1 | cira | - | -', 'E4: resident of Cedros');

-- Escenario 5: un guardia solo ve su sección
select is(pg_temp.sees_all(pg_temp.id('gus')), 'Uno | Norte | Lomas Robles | L1 R1 R2 | gus | - | -', 'E5: guard of Norte');

-- Escenario 6: la administración escribe dentro de su ámbito y no fuera
create function pg_temp.new_subdivision(s text) returns text language sql as $$
  select format('insert into public.subdivisions (section_id, name, normalized_name) values (%L, ''X'', ''X'')', pg_temp.id(s)) $$;
create function pg_temp.new_unit(d text) returns text language sql as $$
  select format('insert into public.units (subdivision_id, label, normalized_label) values (%L, ''X'', ''X'')', pg_temp.id(d)) $$;
create function pg_temp.new_resident(u text) returns text language sql as $$
  select format('insert into public.accounts (email, role, unit_id, status) values (''x'', ''resident'', %L, ''active'')', pg_temp.id(u)) $$;
create function pg_temp.new_guard(s text) returns text language sql as $$
  select format('insert into public.accounts (email, role, section_id, status) values (''x'', ''guard'', %L, ''active'')', pg_temp.id(s)) $$;
create function pg_temp.deactivate(e text) returns text language sql as $$
  select format('update public.accounts set status = ''deactivated'' where email = %L', e) $$;

select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_subdivision('norte')), '1', 'E6: section admin, subdivision inside');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_unit('lomas')), '1', 'E6: section admin, unit inside');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_resident('R1')), '1', 'E6: section admin, resident inside');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_guard('norte')), '1', 'E6: section admin, guard inside');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.deactivate('ana')), '1', 'E6: section admin, deactivates inside');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_subdivision('sur')), '42501', 'E6: section admin, subdivision in Sur');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_subdivision('este')), '42501', 'E6: section admin, subdivision in Dos');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_unit('sauces')), '42501', 'E6: section admin, unit in Sur');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_unit('cedros')), '42501', 'E6: section admin, unit in Dos');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_resident('S1')), '42501', 'E6: section admin, resident in Sur');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.new_guard('sur')), '42501', 'E6: section admin, guard in Sur');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.deactivate('sol')), '0', 'E6: section admin, deactivates in Sur');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.new_unit('robles')), '1', 'E6: subdivision admin, unit inside');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.new_unit('lomas')), '42501', 'E6: subdivision admin, unit in Lomas');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.new_subdivision('norte')), '42501', 'E6: subdivision admin, new subdivision');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.new_guard('norte')), '42501', 'E6: subdivision admin, guard');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.deactivate('gus')), '0', 'E6: subdivision admin, deactivates a guard');
select is(pg_temp.tries(pg_temp.id('admin-uno'), 'delete from public.units'), '42501', 'E6: admins never delete');
select is(pg_temp.tries(pg_temp.id('admin-uno'), 'update public.units set label = ''X'''), '42501', 'E6: admins do not rename units');

-- Escenario 7: una cuenta no se puede mover fuera del ámbito
select is(pg_temp.tries(pg_temp.id('admin-norte'), format('update public.accounts set unit_id = %L where email = ''ana''', pg_temp.id('R2'))), '1', 'E7: inside the scope it can move');
select is(pg_temp.tries(pg_temp.id('admin-norte'), format('update public.accounts set unit_id = %L where email = ''ana''', pg_temp.id('S1'))), '42501', 'E7: not to Sur');
-- With no WHERE, Postgres does not apply the read policy to the new row: only `with check` stops this one.
select is(pg_temp.tries(pg_temp.id('admin-norte'), format('update public.accounts set role = ''resident'', section_id = null, unit_id = %L', pg_temp.id('S1'))), '42501', 'E7: not to Sur, all at once');

-- Escenario 8: residentes y guardias no escriben
select is(pg_temp.tries(pg_temp.id('ana'), pg_temp.new_unit('robles')), '42501', 'E8: resident, unit');
select is(pg_temp.tries(pg_temp.id('ana'), pg_temp.new_resident('R1')), '42501', 'E8: resident, account');
select is(pg_temp.tries(pg_temp.id('ana'), format('update public.accounts set unit_id = %L where email = ''ana''', pg_temp.id('R2'))), '0', 'E8: resident, own account');
select is(pg_temp.tries(pg_temp.id('ana'), format('insert into public.admin_scopes (user_id, residential_id) values (%L, %L)', pg_temp.id('admin-uno'), pg_temp.id('uno'))), '42501', 'E8: resident, scope');
select is(pg_temp.tries(pg_temp.id('gus'), pg_temp.new_unit('robles')), '42501', 'E8: guard, unit');
select is(pg_temp.tries(pg_temp.id('gus'), pg_temp.new_guard('norte')), '42501', 'E8: guard, account');
select is(pg_temp.tries(pg_temp.id('gus'), pg_temp.deactivate('gus')), '0', 'E8: guard, own account');
select is(pg_temp.tries(pg_temp.id('admin-norte'), format('insert into public.admin_scopes (user_id, residential_id) values (%L, %L)', pg_temp.id('admin-norte'), pg_temp.id('uno'))), '42501', 'E8: not even an admin widens their scope');

-- Escenario 9: la auditoría no se falsifica
create function pg_temp.audit(actor text, act text, s text, d text, a text) returns text language sql as $$
  select format('insert into public.audit_entries (actor_id, occurred_at, action, section_id, subdivision_id, account_id) values (%L, now(), %L, %L, %L, %L)',
                pg_temp.id(actor), act, pg_temp.id(s), pg_temp.id(d), pg_temp.id(a)) $$;
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.audit('admin-norte', 'SUBDIVISION_CREATED', 'norte', 'robles', null)), '1', 'E9: own entry about a subdivision');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.audit('admin-norte', 'ACCOUNT_INVITED', null, null, 'ana')), '1', 'E9: own entry about an account');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.audit('admin-uno', 'UNIT_BATCH_CREATED', null, 'robles', null)), '42501', 'E9: in the name of someone else');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.audit('admin-norte', 'UNIT_BATCH_CREATED', null, 'sauces', null)), '42501', 'E9: about a subdivision out of scope');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.audit('admin-norte', 'ACCOUNT_DEACTIVATED', null, null, 'sol')), '42501', 'E9: about an account out of scope');
select is(pg_temp.tries(pg_temp.id('admin-norte'), pg_temp.audit('admin-norte', 'UNIT_BATCH_CREATED', null, 'robles', 'sol')), '42501', 'E9: in scope, but also naming an account out of it');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.audit('admin-robles', 'SUBDIVISION_CREATED', 'norte', 'robles', null)), '42501', 'E9: in scope, but also naming a section above it');
select is(pg_temp.tries(pg_temp.id('ana'), pg_temp.audit('ana', 'UNIT_BATCH_CREATED', null, 'robles', null)), '42501', 'E9: a resident records nothing');
select is(pg_temp.tries(pg_temp.id('admin-norte'), 'update public.audit_entries set details = ''{}'''), '42501', 'E9: editing');
select is(pg_temp.tries(pg_temp.id('admin-norte'), 'delete from public.audit_entries'), '42501', 'E9: deleting');

-- Escenario 10: nadie entra por fuera de la aplicación (constraints.test.sql: el servidor no tiene permisos propios)
select ok(not (select rolbypassrls or rolcanlogin or rolsuper from pg_roles where rolname = 'condominia_app'), 'E10: the app role obeys RLS and cannot log in');
select ok(not (select rolbypassrls or rolsuper or rolcreaterole or rolcreatedb from pg_roles where rolname = 'condominia_server'), 'E10: the server has no special powers');
select is((select string_agg(rolname, ' ') from pg_roles where pg_has_role(oid, 'condominia_app', 'MEMBER') and not rolsuper and rolname <> 'condominia_app'),
  'condominia_server', 'E10: only the server can become the app role');

-- What the server gets with its own connection, without acting for anyone.
create function pg_temp.server_tries(statement text) returns text language plpgsql as $$
begin
  perform set_config('role', 'condominia_server', true);
  execute statement;
  perform set_config('role', 'none', true);
  return 'allowed';
exception
  when others then return sqlstate;
end $$;
select is(
  (select string_agg(t || ' ' || pg_temp.server_tries(format('select from public.%I', t)), ', ' order by t collate "C")
   from unnest(array['accounts','admin_scopes','assistant_threads','audit_entries','residentials','rule_articles','rule_chunks','rulebooks','sections','subdivisions','units']) t),
  'accounts 42501, admin_scopes 42501, assistant_threads 42501, audit_entries 42501, residentials 42501, rule_articles 42501, rule_chunks 42501, rulebooks 42501, sections 42501, subdivisions 42501, units 42501',
  'E10: a query that forgets to act for a user fails, instead of returning everything');
select is(pg_temp.server_tries('select private.forget_old_threads()'), '42501', 'E10: the server cannot call the private functions either');
select is(pg_temp.server_tries('update auth.users set email = email'), '42501', 'E10: nor change who people are');

-- Las contraseñas y las sesiones no están al alcance de ninguna consulta en nombre de un usuario (acceso §6)
select is(
  (select string_agg(t || ' ' || pg_temp.tries(pg_temp.id('admin-uno'), format('select from auth.%I', t)), ', ' order by t collate "C")
   from unnest(array['credentials','rate_limits','sessions','users','verifications']) t),
  'credentials 42501, rate_limits 42501, sessions 42501, users 42501, verifications 42501', 'E10: not even an admin reads passwords or sessions');

select * from finish();
rollback;
