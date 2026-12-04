-- Supabase JS/PostgREST calls exposed RPCs in public. Keep token state private
-- and expose only security-definer wrappers executable by service_role.
create or replace function public.issue_installation_token(
  p_digest bytea,
  p_purpose text,
  p_expires_at timestamptz
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.issue_installation_token(p_digest, p_purpose, p_expires_at);
$$;

create or replace function public.validate_installation_token(p_digest bytea)
returns text
language sql
security definer
set search_path = ''
as $$
  select private.validate_installation_token(p_digest);
$$;

create or replace function public.complete_initial_owner(
  p_digest bytea,
  p_user_id uuid,
  p_organization_name text
)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.complete_initial_owner(p_digest, p_user_id, p_organization_name);
$$;

revoke all on function public.issue_installation_token(bytea, text, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.validate_installation_token(bytea)
  from public, anon, authenticated, service_role;
revoke all on function public.complete_initial_owner(bytea, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.issue_installation_token(bytea, text, timestamptz) to service_role;
grant execute on function public.validate_installation_token(bytea) to service_role;
grant execute on function public.complete_initial_owner(bytea, uuid, text) to service_role;

notify pgrst, 'reload schema';
