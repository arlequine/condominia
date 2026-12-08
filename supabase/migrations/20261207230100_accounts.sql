-- HU-02 · Accounts of residents and guards, and the scopes of the admins.

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 1 and 254), -- R-05, R-06, R-14
  role text not null,
  unit_id uuid references public.units,
  section_id uuid references public.sections,
  status text not null check (status in ('invited', 'active', 'deactivated')),
  code_hash text,
  code_expires_at timestamptz,
  -- Exactly one assignment, the one its role asks for (R-01, R-02).
  constraint accounts_assignment check (
    case role
      when 'resident' then unit_id is not null and section_id is null
      when 'guard' then section_id is not null and unit_id is null
      else false
    end
  ),
  -- Only an invitation has an activation code, and always with its expiry (R-08 to R-10).
  constraint accounts_activation check (
    case status
      when 'invited' then code_hash is not null and code_expires_at is not null
      else code_hash is null and code_expires_at is null
    end
  )
);

create index on public.accounts (unit_id);
create index on public.accounts (section_id);

-- Actor.scopes in the domain. Who assigns them is still open (P-07 and P-08 of HU-01).
create table public.admin_scopes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  residential_id uuid references public.residentials,
  section_id uuid references public.sections,
  subdivision_id uuid references public.subdivisions,
  constraint admin_scopes_one_target check (num_nonnulls(residential_id, section_id, subdivision_id) = 1),
  unique nulls not distinct (user_id, residential_id, section_id, subdivision_id)
);

-- The audit log also records accounts, by id and never by email (R-13).
alter table public.audit_entries add column account_id uuid references public.accounts;
create index on public.audit_entries (account_id);
alter table public.audit_entries drop constraint audit_entries_action_object;
alter table public.audit_entries add constraint audit_entries_action_object check (
  case action
    when 'SUBDIVISION_CREATED' then subdivision_id is not null and section_id is not null
    when 'UNIT_BATCH_CREATED' then subdivision_id is not null
    when 'ACCOUNT_INVITED' then account_id is not null
    when 'ACCOUNT_ACTIVATED' then account_id is not null
    when 'ACCOUNT_DEACTIVATED' then account_id is not null
    else false
  end
);

alter table public.accounts enable row level security;
alter table public.admin_scopes enable row level security;
