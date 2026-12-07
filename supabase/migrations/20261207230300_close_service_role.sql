-- RNF-05 · A-07: not even the secret key opens the tables through the Supabase API. Its role bypasses RLS, so a
-- leaked key would read and delete everything without the domain's validation or audit. The app does not use it,
-- and creating users with the key still works: the auth server has its own role.
revoke all on all tables in schema public from service_role;
alter default privileges in schema public revoke all on tables from service_role;
