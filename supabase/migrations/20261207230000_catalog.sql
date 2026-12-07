-- HU-01 · Catalog: residential > section > subdivision > unit, and the audit log.
-- Normalized forms are computed by the domain (TypeScript); the database only keeps them unique.

-- Closed by default. Supabase grants app users every privilege on new tables, TRUNCATE included,
-- which RLS does not filter. Each privilege is granted back along with its policy.
alter default privileges in schema public revoke all on tables from anon, authenticated;

create table public.residentials (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  residential_id uuid not null references public.residentials,
  name text not null,
  normalized_name text not null,
  unique (residential_id, normalized_name) -- R-10
);

create table public.subdivisions (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections,
  name text not null,
  normalized_name text not null check (char_length(normalized_name) between 1 and 80),
  unique (section_id, normalized_name) -- R-08, R-12
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  subdivision_id uuid not null references public.subdivisions,
  label text not null,
  normalized_label text not null check (char_length(normalized_label) between 1 and 20),
  unique (subdivision_id, normalized_label) -- R-03, R-12
);

create table public.audit_entries (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique, -- insertion order
  actor_id uuid not null, -- no foreign key: the entry outlives the user
  occurred_at timestamptz not null,
  action text not null,
  section_id uuid references public.sections,
  subdivision_id uuid references public.subdivisions,
  details jsonb not null default '{}', -- the rest of the entry: names, labels
  constraint audit_entries_action_object check (
    case action
      when 'SUBDIVISION_CREATED' then subdivision_id is not null and section_id is not null
      when 'UNIT_BATCH_CREATED' then subdivision_id is not null
      else false
    end
  )
);

create index on public.audit_entries (section_id);
create index on public.audit_entries (subdivision_id);

-- RNF-04: write-only. The trigger also stops roles that bypass RLS.
create function public.reject_audit_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_entries is append-only' using errcode = 'insufficient_privilege';
end;
$$;

create trigger audit_entries_append_only
  before update or delete on public.audit_entries
  for each row execute function public.reject_audit_change();

revoke update, delete, truncate on public.audit_entries from service_role;

-- No policies yet: app users see nothing.
alter table public.residentials enable row level security;
alter table public.sections enable row level security;
alter table public.subdivisions enable row level security;
alter table public.units enable row level security;
alter table public.audit_entries enable row level security;
