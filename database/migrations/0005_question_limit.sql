-- How many questions each person asks the assistant in 24 hours (specs/asistente-reglamento.md, B-22).

-- Closed: no policies and no grants. The app only goes through the function below, so nobody reads who asked and when,
-- nor deletes it to ask again.
alter table public.assistant_questions enable row level security;

-- True if the question was recorded; false if whoever asks has none left. Counting and recording are one step: two
-- questions at once would both read the same count, so those of each person wait for each other until the transaction ends.
create function private.record_question(most integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  asker uuid := private.user_id();
begin
  perform pg_advisory_xact_lock(hashtextextended('assistant_questions:' || asker::text, 0));
  -- clock_timestamp: the transaction may have started before waiting.
  delete from public.assistant_questions where asker_id = asker and asked_at <= clock_timestamp() - interval '24 hours';
  if (select count(*) from public.assistant_questions where asker_id = asker) >= most then
    return false;
  end if;
  insert into public.assistant_questions (asker_id, asked_at) values (asker, clock_timestamp());
  return true;
end;
$$;

revoke execute on function private.record_question(integer) from public;
grant execute on function private.record_question(integer) to condominia_app;
