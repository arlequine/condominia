-- HU-12 · The rules of each subdivision, searchable by meaning (specs/hu-12-reglamento.md).

create extension if not exists vector with schema extensions;
-- The app role compares vectors with the operators of that schema.
grant usage on schema extensions to condominia_app;

create table public.rulebooks (
  id uuid primary key default gen_random_uuid(),
  subdivision_id uuid not null references public.subdivisions,
  name text not null check (char_length(name) between 1 and 80),
  normalized_name text not null,
  unique (subdivision_id, normalized_name), -- R-14
  unique (id, subdivision_id) -- for the foreign key of the articles
);

-- subdivision_id repeats the rulebook's so that RLS does not need a join. The foreign key keeps both equal.
create table public.rule_articles (
  id uuid primary key default gen_random_uuid(),
  rulebook_id uuid not null,
  subdivision_id uuid not null,
  title text not null check (char_length(title) between 1 and 80),
  normalized_title text not null,
  body text not null check (char_length(body) between 1 and 10000),
  version integer not null default 1 check (version >= 1), -- R-17
  status text not null default 'pending' check (status in ('pending', 'indexed', 'withdrawn')), -- R-04, R-18
  foreign key (rulebook_id, subdivision_id) references public.rulebooks (id, subdivision_id),
  unique (id, subdivision_id) -- for the foreign key of the chunks
);

-- A withdrawn article leaves its title free (R-01, R-18).
create unique index rule_articles_title_key on public.rule_articles (rulebook_id, normalized_title) where status <> 'withdrawn';

-- The same here, so that RLS does not need a join on every search: a chunk cannot show up in a subdivision that is not its article's.
create table public.rule_chunks (
  article_id uuid not null,
  subdivision_id uuid not null,
  position integer not null check (position >= 0),
  content text not null check (char_length(content) between 1 and 1000), -- R-06
  embedding extensions.vector(1024) not null, -- ADR-0017
  primary key (article_id, position), -- R-05
  foreign key (article_id, subdivision_id) references public.rule_articles (id, subdivision_id)
);

-- No vector index: an exact search is always right and fast enough for this many chunks.
create index on public.rule_chunks (subdivision_id);

alter table public.audit_entries drop constraint audit_entries_action_object;
alter table public.audit_entries add constraint audit_entries_action_object check (
  case action
    when 'SUBDIVISION_CREATED' then subdivision_id is not null and section_id is not null
    when 'UNIT_BATCH_CREATED' then subdivision_id is not null
    when 'RULEBOOK_CREATED' then subdivision_id is not null
    when 'RULE_ARTICLE_PUBLISHED' then subdivision_id is not null
    when 'RULE_ARTICLE_EDITED' then subdivision_id is not null
    when 'RULE_ARTICLE_WITHDRAWN' then subdivision_id is not null
    when 'ACCOUNT_INVITED' then account_id is not null
    when 'ACCOUNT_ACTIVATED' then account_id is not null
    when 'ACCOUNT_DEACTIVATED' then account_id is not null
    else false
  end
);

-- ---------------------------------------------------------------- Who reads and writes (R-02, R-07)

alter table public.rulebooks enable row level security;
alter table public.rule_articles enable row level security;
alter table public.rule_chunks enable row level security;

-- An article always starts pending at version 1, and never changes rulebook. Nobody deletes rulebooks or articles.
-- Chunks are the exception to RNF-05 A-05: they derive from the article, and an old one must not be found (R-16).
grant select on public.rulebooks, public.rule_articles, public.rule_chunks to condominia_app;
grant insert (id, subdivision_id, name, normalized_name) on public.rulebooks to condominia_app;
grant insert (id, rulebook_id, subdivision_id, title, normalized_title, body) on public.rule_articles to condominia_app;
grant update (title, normalized_title, body, version, status) on public.rule_articles to condominia_app;
grant insert, delete on public.rule_chunks to condominia_app;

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
