-- Assistant · What the database guarantees about conversations (specs/asistente-reglamento.md, B-14, B-15 and B-22).
-- Run with: pnpm run test:db
begin;
create schema tap; -- apart, so that what is ours is all there is in public
create extension pgtap with schema tap;
set local search_path = public, tap;
select plan(27);

-- ---------------------------------------------------------------- Helpers

-- From here to the end of the (sub)transaction, queries run as the app does it for this user. Null: no session.
create function pg_temp.login(who uuid) returns void language plpgsql as $$
begin
  perform set_config('app.user_id', coalesce(who::text, ''), true);
  perform set_config('role', 'condominia_app', true);
end $$;

-- The only value of a query, as this user, or its error code.
create function pg_temp.gets(who uuid, query text) returns text language plpgsql as $$
declare found text;
begin
  perform pg_temp.login(who);
  execute query into found;
  perform set_config('role', 'none', true);
  return coalesce(found, '-');
exception
  when others then return sqlstate;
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

-- Readable fixed ids: 'ana' -> always the same uuid.
create function pg_temp.id(name text) returns uuid language sql immutable as $$ select md5(name)::uuid $$;

-- What PostgresSaver keeps of a conversation, one row in each of its tables.
create function pg_temp.remember(thread text) returns void language sql as $$
  insert into assistant_memory.checkpoints (thread_id, checkpoint_id, checkpoint) values (thread, 'c1', '{}');
  insert into assistant_memory.checkpoint_blobs (thread_id, channel, version, type) values (thread, 'messages', '1', 'json');
  insert into assistant_memory.checkpoint_writes (thread_id, checkpoint_id, task_id, idx, channel, blob) values (thread, 'c1', 't1', 0, 'messages', '\x00');
$$;
create function pg_temp.remembered(thread text) returns bigint language sql as $$
  select (select count(*) from assistant_memory.checkpoints where thread_id = thread)
       + (select count(*) from assistant_memory.checkpoint_blobs where thread_id = thread)
       + (select count(*) from assistant_memory.checkpoint_writes where thread_id = thread);
$$;

-- ---------------------------------------------------------------- Data

insert into auth.users (id, email) select pg_temp.id(a), a from unnest(array['ana', 'cira']) a;
insert into public.assistant_threads (id, owner_id) values (pg_temp.id('t-ana'), pg_temp.id('ana')), (pg_temp.id('t-cira'), pg_temp.id('cira'));
select pg_temp.remember(pg_temp.id('t-ana')::text);
select pg_temp.remember(pg_temp.id('t-cira')::text);

-- ---------------------------------------------------------------- B-15: only its owner

select is(pg_temp.gets(pg_temp.id('ana'), 'select string_agg(id::text, '','') from public.assistant_threads'), pg_temp.id('t-ana')::text,
  'Ana sees only her conversations');
select is(pg_temp.gets(null, 'select count(*) from public.assistant_threads'), '0', 'without a session, no conversation is seen');
select is(pg_temp.tries(pg_temp.id('ana'), format('update public.assistant_threads set last_asked_at = now() where id = %L', pg_temp.id('t-ana'))), '1',
  'Ana records a question in her conversation');
select is(pg_temp.tries(pg_temp.id('ana'), format('update public.assistant_threads set last_asked_at = now() where id = %L', pg_temp.id('t-cira'))), '0',
  'Ana cannot touch a conversation of Cira: for her, it does not exist');
select is(pg_temp.tries(pg_temp.id('ana'), format('insert into public.assistant_threads (owner_id) values (%L)', pg_temp.id('ana'))), '1',
  'Ana starts a conversation of her own');
select is(pg_temp.tries(pg_temp.id('ana'), format('insert into public.assistant_threads (owner_id) values (%L)', pg_temp.id('cira'))), '42501',
  'Ana cannot start a conversation in the name of Cira');
select is(pg_temp.tries(pg_temp.id('ana'), format('insert into public.assistant_threads (id, owner_id) values (%L, %L)', pg_temp.id('mine'), pg_temp.id('ana'))), '42501',
  'the id of a conversation is never chosen by whoever asks');
select is(pg_temp.tries(pg_temp.id('ana'), format('update public.assistant_threads set owner_id = %L where id = %L', pg_temp.id('ana'), pg_temp.id('t-ana'))), '42501',
  'a conversation never changes owner');
select is(pg_temp.tries(pg_temp.id('ana'), format('delete from public.assistant_threads where id = %L', pg_temp.id('t-ana'))), '42501',
  'the app never deletes conversations: retention does (B-14)');

-- ---------------------------------------------------------------- What PostgresSaver keeps: only for the server

select is(pg_temp.gets(pg_temp.id('ana'), 'select count(*) from assistant_memory.checkpoints'), '42501', 'the app role cannot read what the checkpointer keeps');
select ok(not has_schema_privilege('condominia_app', 'assistant_memory', 'usage'), 'condominia_app has no access to assistant_memory');
select ok(not has_schema_privilege('public', 'assistant_memory', 'usage'), 'nor does everyone');
select is((select max(v) from assistant_memory.checkpoint_migrations), 5, 'the migrations of PostgresSaver 1.2.0 are recorded: setup() has nothing to do');

-- ---------------------------------------------------------------- B-14: deleting a conversation deletes what it kept

delete from public.assistant_threads where id = pg_temp.id('t-cira');
select is(pg_temp.remembered(pg_temp.id('t-cira')::text), 0::bigint, 'deleting a conversation deletes its checkpoints, blobs and writes');
select is(pg_temp.remembered(pg_temp.id('t-ana')::text), 3::bigint, 'and nothing of the others');
delete from auth.users where id = pg_temp.id('ana');
select is((select count(*) from public.assistant_threads where owner_id = pg_temp.id('ana')), 0::bigint, 'deleting a person deletes their conversations');
select is(pg_temp.remembered(pg_temp.id('t-ana')::text), 0::bigint, 'and what they kept');

-- ---------------------------------------------------------------- Retention (P-10: run by hand until S14)

insert into auth.users (id, email) values (pg_temp.id('eva'), 'eva');
insert into public.assistant_threads (id, owner_id, last_asked_at) values
  (pg_temp.id('old'), pg_temp.id('eva'), now() - interval '90 days 1 second'), (pg_temp.id('recent'), pg_temp.id('eva'), now() - interval '89 days');
select private.forget_old_threads();
select is((select string_agg(id::text, ',') from public.assistant_threads where owner_id = pg_temp.id('eva')), pg_temp.id('recent')::text,
  'a conversation is deleted 90 days after its last question');
select is(pg_temp.gets(pg_temp.id('eva'), 'select private.forget_old_threads()'), '42501', 'the app role cannot run the retention');

-- ---------------------------------------------------------------- B-22: how many questions each person asked

insert into public.assistant_questions (asker_id, asked_at) values
  (pg_temp.id('eva'), now() - interval '24 hours 1 second'), (pg_temp.id('eva'), now() - interval '23 hours'), (pg_temp.id('cira'), now() - interval '25 hours');
select is(pg_temp.gets(pg_temp.id('eva'), 'select private.record_question(2)'), 'true', 'only the last 24 hours count');
select is((select count(*) from public.assistant_questions where asker_id = pg_temp.id('eva')), 2::bigint, 'what is older is deleted when they ask');
select is((select count(*) from public.assistant_questions where asker_id = pg_temp.id('cira')), 1::bigint, 'and nothing of the others');
select is(pg_temp.gets(pg_temp.id('eva'), 'select private.record_question(2)'), 'false', 'at the limit, no other question is recorded');
select is(pg_temp.gets(null, 'select private.record_question(2)'), '23502', 'without a session, there is nobody to count for');
select is(pg_temp.gets(pg_temp.id('eva'), 'select count(*) from public.assistant_questions'), '42501', 'the app cannot read who asked and when');
select is(pg_temp.tries(pg_temp.id('eva'), 'delete from public.assistant_questions'), '42501', 'nor delete it, to ask again');
delete from auth.users where id = pg_temp.id('eva');
select is((select count(*) from public.assistant_questions where asker_id = pg_temp.id('eva')), 0::bigint, 'deleting a person deletes it');

select * from finish();
rollback;
