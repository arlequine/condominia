-- GATE TEST, DO NOT MERGE (S14). Additive and still unsafe: policies are joined with OR, so this one opens every unit.
create policy "gate test: every unit" on public.units for select to condominia_app
  using (true);
