begin;

create extension if not exists pgtap with schema extensions;

select plan(5);

select has_function(
  'public',
  'create_owner_organization',
  array['text'],
  'legacy self-registration function is retained only for migration compatibility'
);

select function_returns(
  'public',
  'create_owner_organization',
  array['text'],
  'uuid',
  'legacy self-registration function signature is unchanged'
);

select ok(
  not has_function_privilege('anon', 'public.create_owner_organization(text)', 'EXECUTE'),
  'anonymous clients cannot create a company through the legacy function'
);

select ok(
  not has_function_privilege('authenticated', 'public.create_owner_organization(text)', 'EXECUTE'),
  'authenticated clients cannot bypass the one-time installation bootstrap'
);

select ok(
  not has_function_privilege('service_role', 'public.create_owner_organization(text)', 'EXECUTE'),
  'the server uses only the token-protected installation completion function'
);

select * from finish();
rollback;
