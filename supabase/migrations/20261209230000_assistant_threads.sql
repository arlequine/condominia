-- Assistant · Conversations that are resumed (specs/asistente-reglamento.md, B-14 and B-15).
--
-- Two halves. public.assistant_threads says whose each conversation is, under RLS: it is the gate (B-15).
-- assistant_memory keeps what PostgresSaver writes. It runs every query with the server connection, never as a user,
-- so RLS cannot protect it: no role of the app or of the public API can even see the schema. The server opens a
-- conversation there only after the gate let it through.

-- ---------------------------------------------------------------- What PostgresSaver keeps

-- The tables its setup() would create (@langchain/langgraph-checkpoint-postgres 1.2.0, migrations 0 to 5), created here
-- so that they are reviewed and have no grants. With its versions recorded, setup() has nothing to do: a test runs it,
-- and fails if a new version of the package brings a migration of its own.
create schema assistant_memory;

create table assistant_memory.checkpoint_migrations (
  v integer primary key
);

create table assistant_memory.checkpoints (
  thread_id text not null,
  checkpoint_ns text not null default '',
  checkpoint_id text not null,
  parent_checkpoint_id text,
  type text,
  checkpoint jsonb not null,
  metadata jsonb not null default '{}',
  primary key (thread_id, checkpoint_ns, checkpoint_id)
);

create table assistant_memory.checkpoint_blobs (
  thread_id text not null,
  checkpoint_ns text not null default '',
  channel text not null,
  version text not null,
  type text not null,
  blob bytea,
  primary key (thread_id, checkpoint_ns, channel, version)
);

create table assistant_memory.checkpoint_writes (
  thread_id text not null,
  checkpoint_ns text not null default '',
  checkpoint_id text not null,
  task_id text not null,
  idx integer not null,
  channel text not null,
  type text,
  blob bytea not null,
  task_path text not null default '',
  primary key (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);

insert into assistant_memory.checkpoint_migrations (v) select generate_series(0, 5);

-- ---------------------------------------------------------------- Whose each conversation is

create table public.assistant_threads (
  id uuid primary key default gen_random_uuid(), -- the thread_id of PostgresSaver
  owner_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  last_asked_at timestamptz not null default now()
);

-- The last one of each person (the screen opens it) and the old ones (retention).
create index on public.assistant_threads (owner_id, last_asked_at desc);
create index on public.assistant_threads (last_asked_at);

alter table public.assistant_threads enable row level security;

-- The id is never chosen by whoever asks, a conversation never changes owner, and the app never deletes one.
grant select, insert (owner_id), update (last_asked_at) on public.assistant_threads to condominia_app;

create policy "read: own" on public.assistant_threads for select to condominia_app
  using (owner_id = private.user_id());

create policy "start: own" on public.assistant_threads for insert to condominia_app
  with check (owner_id = private.user_id());

create policy "ask: in its own" on public.assistant_threads for update to condominia_app
  using (owner_id = private.user_id())
  with check (owner_id = private.user_id());

-- ---------------------------------------------------------------- Forgetting (B-14)

-- Deleting a conversation, by retention or because its owner was deleted, deletes what PostgresSaver kept of it.
create function private.forget_thread_memory() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from assistant_memory.checkpoint_writes where thread_id = old.id::text;
  delete from assistant_memory.checkpoint_blobs where thread_id = old.id::text;
  delete from assistant_memory.checkpoints where thread_id = old.id::text;
  return old;
end $$;

create trigger forget_thread_memory after delete on public.assistant_threads
  for each row execute function private.forget_thread_memory();

-- 90 days after its last question. Until a scheduled task runs it (P-10, S14), it is run by hand.
create function private.forget_old_threads() returns void
language sql security definer set search_path = '' as $$
  delete from public.assistant_threads where last_asked_at < now() - interval '90 days';
$$;

revoke execute on function private.forget_thread_memory() from public;
revoke execute on function private.forget_old_threads() from public;
