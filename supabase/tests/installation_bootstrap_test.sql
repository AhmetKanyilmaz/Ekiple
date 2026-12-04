begin;

create extension if not exists pgtap with schema extensions;

select plan(33);

select has_table(
  'private',
  'installation_tokens',
  'installation tokens are stored in the private schema'
);
select has_function(
  'private',
  'issue_installation_token',
  array['bytea', 'text', 'timestamp with time zone'],
  'service role can issue an installation token'
);
select has_function(
  'private',
  'validate_installation_token',
  array['bytea'],
  'service role can validate an installation token'
);
select has_function(
  'private',
  'complete_initial_owner',
  array['bytea', 'uuid', 'text'],
  'service role can transactionally complete owner setup'
);
select has_function(
  'public',
  'issue_installation_token',
  array['bytea', 'text', 'timestamp with time zone'],
  'service role can call the token issuer through PostgREST'
);
select has_function(
  'public',
  'validate_installation_token',
  array['bytea'],
  'server can validate a token through PostgREST'
);
select has_function(
  'public',
  'complete_initial_owner',
  array['bytea', 'uuid', 'text'],
  'server can complete owner setup through PostgREST'
);
select function_returns(
  'private',
  'complete_initial_owner',
  array['bytea', 'uuid', 'text'],
  'uuid',
  'owner setup returns the created or recovered organization id'
);
select ok(
  not exists (
    select 1
    from information_schema.columns
    where table_schema = 'private'
      and table_name = 'installation_tokens'
      and column_name = 'raw_token'
  ),
  'the raw one-time token is never stored'
);
select ok(
  has_function_privilege(
    'service_role',
    'private.issue_installation_token(bytea,text,timestamp with time zone)',
    'EXECUTE'
  ),
  'only the service role receives the token issuance capability'
);
select ok(
  has_function_privilege(
    'service_role',
    'private.complete_initial_owner(bytea,uuid,text)',
    'EXECUTE'
  ),
  'service role receives the owner completion capability'
);
select ok(
  not has_function_privilege(
    'anon',
    'private.issue_installation_token(bytea,text,timestamp with time zone)',
    'EXECUTE'
  ),
  'anonymous clients cannot issue installation tokens'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'private.complete_initial_owner(bytea,uuid,text)',
    'EXECUTE'
  ),
  'authenticated clients cannot consume installation tokens'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.complete_initial_owner(bytea,uuid,text)',
    'EXECUTE'
  ),
  'service role can complete owner setup through the public API schema'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.complete_initial_owner(bytea,uuid,text)',
    'EXECUTE'
  ),
  'authenticated clients cannot invoke the public setup wrapper'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.issue_installation_token(bytea,text,timestamp with time zone)',
    'EXECUTE'
  ),
  'anonymous clients cannot mint installation tokens through PostgREST'
);
select ok(
  not has_table_privilege('anon', 'private.installation_tokens', 'SELECT'),
  'anonymous clients cannot read token digests'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.create_owner_organization(text)',
    'EXECUTE'
  ),
  'general self-registration RPC is closed'
);

-- Lifecycle assertions below run after a clean database reset, as they must
-- prove that a new installation starts with no organization or memberships.
insert into auth.users (
  id,
  email,
  email_confirmed_at,
  raw_user_meta_data
) values
  (
    'c5000000-0000-4000-8000-000000000001',
    'bootstrap-owner@test.invalid',
    statement_timestamp(),
    '{"display_name":"Bootstrap Owner"}'::jsonb
  ),
  (
    'c5000000-0000-4000-8000-000000000002',
    'recovery-owner@test.invalid',
    statement_timestamp(),
    '{"display_name":"Recovery Owner"}'::jsonb
  );

create temporary table bootstrap_test_baseline on commit drop as
select pg_catalog.count(*)::bigint as organization_count
from public.organizations;

select case
  when exists (select 1 from public.organizations) then throws_ok(
    $$select private.issue_installation_token(
        decode(repeat('a0', 32), 'hex'),
        'initial',
        statement_timestamp() + interval '1 hour'
      )$$,
    'P0001',
    'installation already has an organization',
    'an existing installation cannot issue a first-owner token'
  )
  else pass('a clean installation can issue its first-owner token')
end;

create temporary table bootstrap_test_tokens (
  purpose text primary key,
  digest bytea not null,
  token_id uuid not null
) on commit drop;

insert into bootstrap_test_tokens (purpose, digest, token_id)
select 'primary',
  decode(repeat('a1', 32), 'hex'),
  case
    when exists (select 1 from public.organizations) then
      private.issue_installation_token(
        decode(repeat('a1', 32), 'hex'),
        'recovery',
        statement_timestamp() + interval '1 hour'
      )
    else
      private.issue_installation_token(
        decode(repeat('a1', 32), 'hex'),
        'initial',
        statement_timestamp() + interval '1 hour'
      )
  end;

select is(
  octet_length((select digest from bootstrap_test_tokens where purpose = 'primary')),
  32,
  'only the SHA-256 digest is supplied to the token store'
);

create temporary table bootstrap_test_organization on commit drop as
select private.complete_initial_owner(
  (select digest from bootstrap_test_tokens where purpose = 'primary'),
  'c5000000-0000-4000-8000-000000000001',
  'Initial Company'
) as organization_id;

select ok(
  (select organization_id is not null from bootstrap_test_organization),
  'setup returns the installed organization'
);
select is(
  (select count(*) from public.organizations),
  (select organization_count + case when organization_count = 0 then 1 else 0 end
   from bootstrap_test_baseline),
  'setup creates a tenant only for a clean installation'
);
select is(
  (
    select membership.role::text
    from public.organization_memberships membership
    join bootstrap_test_organization result
      on result.organization_id = membership.organization_id
    where membership.user_id = 'c5000000-0000-4000-8000-000000000001'
  ),
  'OWNER',
  'initial setup grants the first user the OWNER role'
);
select ok(
  exists (
    select 1
    from private.installation_tokens token
    where token.token_id = (select token_id from bootstrap_test_tokens where purpose = 'primary')
      and token.consumed_at is not null
  ),
  'successful setup consumes the initial token'
);
select throws_ok(
  $$select private.complete_initial_owner(
      (select digest from bootstrap_test_tokens where purpose = 'primary'),
      'c5000000-0000-4000-8000-000000000001',
      'Replay Company'
    )$$,
  'P0001',
  'installation token is invalid or expired',
  'a consumed setup token cannot be replayed'
);
select throws_ok(
  $$select private.issue_installation_token(
      decode(repeat('a2', 32), 'hex'),
      'initial',
      statement_timestamp() + interval '1 hour'
    )$$,
  'P0001',
  'installation already has an organization',
  'a second organization cannot be bootstrapped'
);

insert into bootstrap_test_tokens (purpose, digest, token_id)
select
  'recovery',
  decode(repeat('b1', 32), 'hex'),
  private.issue_installation_token(
    decode(repeat('b1', 32), 'hex'),
    'recovery',
    statement_timestamp() + interval '1 hour'
  );

select is(
  private.complete_initial_owner(
    (select digest from bootstrap_test_tokens where purpose = 'recovery'),
    'c5000000-0000-4000-8000-000000000002',
    'Ignored Recovery Name'
  ),
  (select organization_id from bootstrap_test_organization),
  'recovery attaches the new owner to the existing organization'
);
select is(
  (select count(*) from public.organizations),
  (select organization_count + case when organization_count = 0 then 1 else 0 end
   from bootstrap_test_baseline),
  'recovery does not create or delete organizations'
);
select is(
  (
    select membership.role::text
    from public.organization_memberships membership
    join bootstrap_test_organization result
      on result.organization_id = membership.organization_id
    where membership.user_id = 'c5000000-0000-4000-8000-000000000002'
  ),
  'OWNER',
  'recovery restores OWNER membership'
);

insert into bootstrap_test_tokens (purpose, digest, token_id)
select
  'expired',
  decode(repeat('c1', 32), 'hex'),
  private.issue_installation_token(
    decode(repeat('c1', 32), 'hex'),
    'recovery',
    statement_timestamp() + interval '1 second'
  );
select pg_sleep(1.1);

select throws_ok(
  $$select private.complete_initial_owner(
      (select digest from bootstrap_test_tokens where purpose = 'expired'),
      'c5000000-0000-4000-8000-000000000002',
      'Expired Company'
    )$$,
  'P0001',
  'installation token is invalid or expired',
  'expired tokens cannot complete setup'
);
select throws_ok(
  $$select private.validate_installation_token(decode(repeat('d1', 32), 'hex'))$$,
  'P0001',
  'installation token is invalid or expired',
  'unknown digests cannot validate'
);

insert into bootstrap_test_tokens (purpose, digest, token_id)
select
  'rollback',
  decode(repeat('e1', 32), 'hex'),
  private.issue_installation_token(
    decode(repeat('e1', 32), 'hex'),
    'recovery',
    statement_timestamp() + interval '1 hour'
  );
select throws_ok(
  $$select private.complete_initial_owner(
      (select digest from bootstrap_test_tokens where purpose = 'rollback'),
      'c5000000-0000-4000-8000-000000000099',
      'Rollback Company'
    )$$,
  'P0001',
  'installation owner could not be verified',
  'missing Auth user aborts the transaction'
);
select ok(
  exists (
    select 1
    from private.installation_tokens token
    where token.token_id = (select token_id from bootstrap_test_tokens where purpose = 'rollback')
      and token.consumed_at is null
  ),
  'failure leaves the token unconsumed for safe retry'
);

select * from finish();
rollback;
