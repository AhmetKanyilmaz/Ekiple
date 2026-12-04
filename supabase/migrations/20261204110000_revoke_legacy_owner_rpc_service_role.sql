-- Supabase grants some public functions to service_role by default; close the
-- legacy registration RPC for that role as well as browser roles.
revoke all on function public.create_owner_organization(text)
from public, anon, authenticated, service_role;
