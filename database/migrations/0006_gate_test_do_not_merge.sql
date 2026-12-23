-- GATE TEST, DO NOT MERGE (S14). Additive and still unsafe: policies are joined with OR, so with this one anyone can
-- write in the audit log in the name of someone else.
create policy "gate test: in anyone's name" on public.audit_entries for insert to condominia_app
  with check (true);
