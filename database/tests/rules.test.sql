-- HU-12 · What the database guarantees about the rules of each subdivision. Run with: pnpm run test:db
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

-- The only value of a query, as this user.
create function pg_temp.gets(who uuid, query text) returns text language plpgsql as $$
declare found text;
begin
  perform pg_temp.login(who);
  execute query into found;
  perform set_config('role', 'none', true);
  return coalesce(found, '-');
end $$;

-- Rows a write affects, or its error code. It is always undone.
create function pg_temp.tries(who uuid, statement text) returns text language plpgsql as $$
declare n int;
begin
  if who is not null then perform pg_temp.login(who); end if;
  execute statement;
  get diagnostics n = row_count;
  raise exception sqlstate 'UNDO0' using message = n::text;
exception
  when sqlstate 'UNDO0' then return sqlerrm;
  when others then return sqlstate;
end $$;

-- Readable fixed ids: 'norte' -> always the same uuid.
create function pg_temp.id(name text) returns uuid language sql immutable as $$ select md5(name)::uuid $$;

-- A vector of length 1 whose cosine similarity to pg_temp.vec(1) is exactly the one given.
create function pg_temp.vec(similarity float8, dimensions int default 1024) returns text language sql immutable as $$
  select (array[similarity, sqrt(1 - similarity * similarity)] || array_fill(0::float8, array[dimensions - 2]))::real[]::text
$$;
create function pg_temp.as_vector(similarity float8) returns text language sql immutable as $$
  select translate(pg_temp.vec(similarity), '{}', '[]')
$$;

create function pg_temp.new_rulebook(d text, name text) returns text language sql as $$
  select format('insert into public.rulebooks (subdivision_id, name, normalized_name) values (%L, %L, %L)', pg_temp.id(d), name, upper(name)) $$;
-- In the rulebook 'book-<subdivision>', unless another one is given.
create function pg_temp.new_article(d text, title text, body text default 'Texto', book text default null) returns text language sql as $$
  select format('insert into public.rule_articles (rulebook_id, subdivision_id, title, normalized_title, body) values (%L, %L, %L, %L, %L)',
                pg_temp.id(coalesce(book, 'book-' || d)), pg_temp.id(d), title, upper(title), body) $$;
create function pg_temp.new_chunk(a text, d text, pos int, txt text default 'Texto', vec text default pg_temp.as_vector(1)) returns text language sql as $$
  select format('insert into public.rule_chunks (article_id, subdivision_id, position, content, embedding) values (%L, %L, %s, %L, %L)',
                pg_temp.id(a), pg_temp.id(d), pos, txt, vec) $$;

-- ---------------------------------------------------------------- Data

insert into public.residentials (id, name) values (pg_temp.id('uno'), 'Uno'), (pg_temp.id('dos'), 'Dos');
insert into public.sections (id, residential_id, name, normalized_name)
  select pg_temp.id(lower(s)), pg_temp.id(r), s, upper(s) from (values ('Norte','uno'), ('Sur','uno'), ('Este','dos')) v(s, r);
insert into public.subdivisions (id, section_id, name, normalized_name)
  select pg_temp.id(lower(d)), pg_temp.id(s), d, upper(d)
  from (values ('Robles','norte'), ('Lomas','norte'), ('Sauces','sur'), ('Cedros','este')) v(d, s);
insert into public.units (id, subdivision_id, label, normalized_label) values (pg_temp.id('R1'), pg_temp.id('robles'), 'R1', 'R1');
insert into public.accounts (id, email, role, unit_id, section_id, status, code_hash, code_expires_at)
  select pg_temp.id(e), e, case when u is null then 'guard' else 'resident' end, pg_temp.id(u), pg_temp.id(s), st,
         case st when 'invited' then 'hash' end, case st when 'invited' then now() end
  from (values ('ana','R1',null,'active'), ('eva','R1',null,'invited'), ('dan','R1',null,'deactivated'),
               ('gus',null,'norte','active'), ('gil',null,'norte','deactivated')) v(e, u, s, st);
insert into auth.users (id, email) select pg_temp.id(a), a from unnest(array['admin-uno','admin-robles']) a;
insert into public.admin_scopes (user_id, residential_id, subdivision_id) values
  (pg_temp.id('admin-uno'), pg_temp.id('uno'), null), (pg_temp.id('admin-robles'), null, pg_temp.id('robles'));
-- One rulebook per subdivision, with one article of one chunk. Robles has another rulebook, empty.
insert into public.rulebooks (id, subdivision_id, name, normalized_name)
  select pg_temp.id(name), pg_temp.id(d), name, upper(name)
  from (values ('book-robles','robles'), ('second-robles','robles'), ('book-lomas','lomas'), ('book-sauces','sauces'), ('book-cedros','cedros')) v(name, d);
insert into public.rule_articles (id, rulebook_id, subdivision_id, title, normalized_title, body)
  select pg_temp.id('art-' || d), pg_temp.id('book-' || d), pg_temp.id(d), d, upper(d), 'Texto' from unnest(array['robles','lomas','sauces','cedros']) d;
insert into public.rule_chunks (article_id, subdivision_id, position, content, embedding)
  select pg_temp.id('art-' || d), pg_temp.id(d), 0, d, pg_temp.as_vector(0.9)::vector
  from unnest(array['robles','lomas','sauces','cedros']) d;

-- ---------------------------------------------------------------- Who finds what (R-07, scenario 5)

create function pg_temp.articles(who text) returns text language sql as $$
  select pg_temp.gets(pg_temp.id(who), 'select string_agg(title, '' '' order by title) from public.rule_articles') $$;
create function pg_temp.chunks(who text) returns text language sql as $$
  select pg_temp.gets(pg_temp.id(who), 'select string_agg(content, '' '' order by content) from public.rule_chunks') $$;

select is(pg_temp.articles('ana') || ' | ' || pg_temp.chunks('ana'), 'robles | robles', 'R-07: a resident, their subdivision');
select is(pg_temp.articles('gus') || ' | ' || pg_temp.chunks('gus'), 'lomas robles | lomas robles', 'R-07: a guard, their section');
select is(pg_temp.articles('admin-uno') || ' | ' || pg_temp.chunks('admin-uno'), 'lomas robles sauces | lomas robles sauces', 'R-07: an admin, their scope');
select is(pg_temp.articles('admin-robles') || ' | ' || pg_temp.chunks('admin-robles'), 'robles | robles', 'R-07: a smaller scope finds less');
select is(pg_temp.articles(null) || ' | ' || pg_temp.chunks(null), '- | -', 'R-07: no session');
select is(pg_temp.articles('stranger') || ' | ' || pg_temp.chunks('stranger'), '- | -', 'R-07: no account');
select is(pg_temp.articles('eva') || ' | ' || pg_temp.chunks('eva'), '- | -', 'R-07: invited resident');
select is(pg_temp.articles('dan') || ' | ' || pg_temp.chunks('dan'), '- | -', 'R-07: deactivated resident');
select is(pg_temp.articles('gil') || ' | ' || pg_temp.chunks('gil'), '- | -', 'R-07: deactivated guard');

create function pg_temp.books(who text) returns text language sql as $$
  select pg_temp.gets(pg_temp.id(who), 'select string_agg(name, '' '' order by name) from public.rulebooks') $$;
select is(pg_temp.books('ana'), 'book-robles second-robles', 'R-07: a resident sees every rulebook of their subdivision');
select is(pg_temp.books('gus'), 'book-lomas book-robles second-robles', 'R-07: a guard, those of their section');
select is(pg_temp.books('admin-uno'), 'book-lomas book-robles book-sauces second-robles', 'R-07: an admin, those of their scope');
select is(pg_temp.books('dan') || pg_temp.books('stranger') || pg_temp.books(null), '---', 'R-07: nobody else sees rulebooks');

-- Scenario 4: ten closer chunks of another residential take no place among the five results.
insert into public.rule_chunks (article_id, subdivision_id, position, content, embedding)
  select pg_temp.id('art-cedros'), pg_temp.id('cedros'), n, 'ajeno', pg_temp.as_vector(0.99)::vector from generate_series(1, 10) n;
insert into public.rule_chunks (article_id, subdivision_id, position, content, embedding)
  select pg_temp.id('art-robles'), pg_temp.id('robles'), n, 'propio-' || n, pg_temp.as_vector(0.9 - n * 0.1)::vector from generate_series(1, 5) n;
select is(
  pg_temp.gets(pg_temp.id('ana'), format(
    'select string_agg(content, '' '' order by distance) from (select content, embedding <=> %L::vector as distance from public.rule_chunks order by distance limit 5) t',
    pg_temp.as_vector(1))),
  'robles propio-1 propio-2 propio-3 propio-4', 'R-07: what is not visible takes no place among the closest');

-- ---------------------------------------------------------------- Who writes (R-02)

select is(pg_temp.tries(pg_temp.id('admin-uno'), pg_temp.new_article('lomas', 'X')), '1', 'R-02: an admin publishes inside their scope');
select is(pg_temp.tries(pg_temp.id('admin-uno'), pg_temp.new_article('cedros', 'X')), '42501', 'R-02: not in another residential');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.new_article('lomas', 'X')), '42501', 'R-02: nor above a smaller scope');
select is(pg_temp.tries(pg_temp.id('ana'), pg_temp.new_article('robles', 'X')), '42501', 'R-02: a resident does not publish');
select is(pg_temp.tries(pg_temp.id('gus'), pg_temp.new_article('robles', 'X')), '42501', 'R-02: a guard does not publish');
select is(pg_temp.tries(pg_temp.id('admin-uno'), pg_temp.new_chunk('art-lomas', 'lomas', 1)), '1', 'R-04: an admin indexes inside their scope');
select is(pg_temp.tries(pg_temp.id('admin-uno'), pg_temp.new_chunk('art-cedros', 'cedros', 50)), '42501', 'R-04: not in another residential');
select is(pg_temp.tries(pg_temp.id('ana'), pg_temp.new_chunk('art-robles', 'robles', 50)), '42501', 'R-04: a resident does not index');
select is(pg_temp.tries(pg_temp.id('gus'), pg_temp.new_chunk('art-robles', 'robles', 50)), '42501', 'R-04: a guard does not index');
select is(pg_temp.tries(pg_temp.id('admin-robles'), 'update public.rule_articles set status = ''indexed'''), '1', 'R-04: an admin marks as indexed only what they manage');
select is(pg_temp.tries(pg_temp.id('ana'), 'update public.rule_articles set status = ''indexed'''), '0', 'R-04: a resident marks nothing');
select is(pg_temp.tries(pg_temp.id('admin-uno'), pg_temp.new_rulebook('lomas', 'X')), '1', 'R-02: an admin creates rulebooks inside their scope');
select is(pg_temp.tries(pg_temp.id('admin-uno'), pg_temp.new_rulebook('cedros', 'X')), '42501', 'R-02: not in another residential');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.new_rulebook('lomas', 'X')), '42501', 'R-02: nor above a smaller scope');
select is(pg_temp.tries(pg_temp.id('ana'), pg_temp.new_rulebook('robles', 'X')), '42501', 'R-02: a resident does not create rulebooks');
select is(pg_temp.tries(pg_temp.id('gus'), pg_temp.new_rulebook('robles', 'X')), '42501', 'R-02: a guard does not create rulebooks');
select is(pg_temp.tries(pg_temp.id('admin-robles'), 'update public.rule_articles set title = ''X'', normalized_title = ''X'', body = ''X'', version = 2, status = ''pending'''), '1', 'R-19: an admin edits only what they manage');
select is(pg_temp.tries(pg_temp.id('ana'), 'update public.rule_articles set body = ''X'''), '0', 'R-02: a resident edits nothing');
select is(pg_temp.tries(pg_temp.id('gus'), 'update public.rule_articles set body = ''X'''), '0', 'R-02: a guard edits nothing');
select is(pg_temp.tries(pg_temp.id('admin-uno'), format('update public.rule_articles set rulebook_id = %L', pg_temp.id('book-lomas'))), '42501', 'R-01: an article does not change rulebook');
select is(pg_temp.tries(pg_temp.id('admin-uno'), format('update public.rule_articles set subdivision_id = %L', pg_temp.id('lomas'))), '42501', 'R-19: nor subdivision');
select is(pg_temp.tries(pg_temp.id('admin-uno'), 'update public.rulebooks set name = ''X'''), '42501', 'a rulebook is not renamed: out of scope');
select is(pg_temp.tries(pg_temp.id('admin-uno'), 'update public.rule_chunks set content = ''X'''), '42501', 'R-16: chunks are replaced, not changed');
select is(pg_temp.tries(pg_temp.id('admin-robles'), 'delete from public.rule_chunks'), '6', 'R-16: an admin removes chunks only of what they manage');
select is(pg_temp.tries(pg_temp.id('ana'), 'delete from public.rule_chunks'), '0', 'R-16: a resident removes none');
select is(pg_temp.tries(pg_temp.id('gus'), 'delete from public.rule_chunks'), '0', 'R-16: a guard removes none');
select is(pg_temp.tries(pg_temp.id('admin-uno'), 'delete from public.rule_articles'), '42501', 'R-18: nobody deletes articles');
select is(pg_temp.tries(pg_temp.id('admin-uno'), 'delete from public.rulebooks'), '42501', 'R-18: nor rulebooks');

-- ---------------------------------------------------------------- What is valid (R-01, R-05, R-06)

select is(pg_temp.tries(null, pg_temp.new_article('robles', repeat('t', 80), repeat('x', 10000))), '1', 'R-01: the longest article');
select is(pg_temp.tries(null, pg_temp.new_article('robles', repeat('t', 81))), '23514', 'R-01: title too long');
select is(pg_temp.tries(null, pg_temp.new_article('robles', '')), '23514', 'R-01: empty title');
select is(pg_temp.tries(null, pg_temp.new_article('robles', 'X', repeat('x', 10001))), '23514', 'R-01: text too long');
select is(pg_temp.tries(null, pg_temp.new_article('robles', 'X', '')), '23514', 'R-01: empty text');
select is(pg_temp.tries(null, pg_temp.new_article('robles', 'Robles')), '23505', 'R-01: the title is unique within its rulebook');
select is(pg_temp.tries(null, pg_temp.new_article('lomas', 'Robles')), '1', 'R-01: another subdivision can have the same title');
select is(pg_temp.tries(null, pg_temp.new_article('robles', 'Robles', 'Texto', 'second-robles')), '1', 'R-01: so can another rulebook of the same one');
select is(pg_temp.tries(null, pg_temp.new_article('robles', 'X', 'Texto', 'book-lomas')), '23503', 'R-19: an article cannot claim a subdivision that is not its rulebook''s');
select is(pg_temp.tries(null, pg_temp.new_rulebook('robles', repeat('n', 80))), '1', 'R-14: the longest name');
select is(pg_temp.tries(null, pg_temp.new_rulebook('robles', repeat('n', 81))), '23514', 'R-14: name too long');
select is(pg_temp.tries(null, pg_temp.new_rulebook('robles', '')), '23514', 'R-14: empty name');
select is(pg_temp.tries(null, pg_temp.new_rulebook('robles', 'Book-robles')), '23505', 'R-14: the name is unique within its subdivision');
select is(pg_temp.tries(null, pg_temp.new_rulebook('lomas', 'Second-robles')), '1', 'R-14: another subdivision can have the same name');
select is((select version from public.rule_articles where id = pg_temp.id('art-robles')), 1, 'an article starts at version 1');
select is(pg_temp.tries(null, 'update public.rule_articles set status = ''archived'''), '23514', 'an unknown status is rejected');
select is((select string_agg(distinct status, ' ') from public.rule_articles where id = pg_temp.id('art-robles')), 'pending', 'R-04: an article starts pending');
select is(pg_temp.tries(null, pg_temp.new_chunk('art-robles', 'robles', 0)), '23505', 'R-05: a chunk is not repeated');
select is(pg_temp.tries(null, pg_temp.new_chunk('art-robles', 'lomas', 50)), '23503', 'R-07: a chunk cannot claim a subdivision that is not its article''s');
select is(pg_temp.tries(null, pg_temp.new_chunk('art-robles', 'robles', 50, repeat('x', 1001))), '23514', 'R-06: chunk too long');
select is(pg_temp.tries(null, pg_temp.new_chunk('art-robles', 'robles', 50, 'x', '[1,0,0]')), '22000', 'ADR-0017: an embedding has 1024 dimensions');

-- ---------------------------------------------------------------- Audit (R-03)

create function pg_temp.audit(act text, d text) returns text language sql as $$
  select format('insert into public.audit_entries (actor_id, occurred_at, action, subdivision_id, details) values (%L, now(), %L, %L, ''{}'')',
                pg_temp.id('admin-robles'), act, pg_temp.id(d)) $$;
select is(array[
  pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.audit('RULEBOOK_CREATED', 'robles')),
  pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.audit('RULE_ARTICLE_PUBLISHED', 'robles')),
  pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.audit('RULE_ARTICLE_EDITED', 'robles')),
  pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.audit('RULE_ARTICLE_WITHDRAWN', 'robles'))
], array['1', '1', '1', '1'], 'R-03: every change is audited');
select is(array[
  pg_temp.tries(null, pg_temp.audit('RULEBOOK_CREATED', null)),
  pg_temp.tries(null, pg_temp.audit('RULE_ARTICLE_PUBLISHED', null)),
  pg_temp.tries(null, pg_temp.audit('RULE_ARTICLE_EDITED', null)),
  pg_temp.tries(null, pg_temp.audit('RULE_ARTICLE_WITHDRAWN', null))
], array['23514', '23514', '23514', '23514'], 'R-03: and always says where');

-- ---------------------------------------------------------------- Withdrawn (R-18). Last, because it changes the data.

update public.rule_articles set status = 'withdrawn' where id = pg_temp.id('art-robles');
select is(pg_temp.tries(pg_temp.id('admin-robles'), 'update public.rule_articles set status = ''pending'''), '0', 'R-18: it does not come back');
select is(pg_temp.tries(pg_temp.id('admin-robles'), 'update public.rule_articles set body = ''X'''), '0', 'R-18: nor is it edited');
select is(pg_temp.tries(pg_temp.id('admin-robles'), pg_temp.new_article('robles', 'Robles')), '1', 'R-18: its title is free');

select * from finish();
rollback;
