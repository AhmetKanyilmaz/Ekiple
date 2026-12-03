begin;

create extension if not exists pgtap with schema extensions;

select plan(5);

-- Run immediately after a default database reset, before loading demo fixtures.
select is(
  (select count(*) from auth.users),
  0::bigint,
  'default reset contains no auth users'
);

select is(
  (select count(*) from public.organizations),
  0::bigint,
  'default reset contains no organizations'
);

select is(
  (select count(*) from public.organization_memberships),
  0::bigint,
  'default reset contains no organization memberships'
);

select is(
  (select count(*) from public.branches),
  0::bigint,
  'default reset contains no branches'
);

select is(
  (select count(*) from public.employees),
  0::bigint,
  'default reset contains no employees'
);

select * from finish();
rollback;
