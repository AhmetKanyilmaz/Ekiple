import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough, Writable } from "node:stream";
import test from "node:test";

import { loadDemoSeed } from "./load-seed.mjs";

const databaseUrl = "postgresql://postgres:secret@127.0.0.1:5432/postgres";
const resetAt = "2026-12-03T20:59:00Z";

// Optional real-PostgreSQL regression tests. All writes use a separate fixture
// namespace in one transaction, which is rolled back on success or failure.
const integrationDatabaseUrl = process.env.DEMO_TEST_DATABASE_URL;
const integrationContainer = process.env.DEMO_TEST_PSQL_CONTAINER;
const probeHelpers = `
create function pg_temp.probe_uuid(category integer, ordinal integer)
returns uuid language sql immutable as $$
  select ('d3980000-0000-4000-8000-' || lpad((category * 1000 + ordinal)::text, 12, '0'))::uuid;
$$;
`;
const reconciledUsers = `
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
select pg_temp.probe_uuid(1, i), 'authenticated', 'authenticated',
  case when i = 1 then 'owner' else 'person-' || i end || '@auth-probe.invalid',
  extensions.crypt('reconciled-fixture-password', extensions.gen_salt('bf')),
  '2026-12-03T20:59:00Z'::timestamptz,
  jsonb_build_object('demo_managed', true, 'demo_organization_id', pg_temp.probe_uuid(0, 1)),
  jsonb_build_object('display_name', 'Reconciled user ' || i)
from generate_series(1, 11) i;
create temp table probe_users_before as
select id, to_jsonb(u) original from auth.users u where id::text like 'd3980000%';
`;
const reconciledIdentities = `
-- Admin Auth creates its own identity UUIDs, not the seed's category-23 IDs.
insert into auth.identities (id, provider_id, user_id, identity_data, provider)
select pg_temp.probe_uuid(24, i), pg_temp.probe_uuid(1, i)::text, pg_temp.probe_uuid(1, i),
  jsonb_build_object('sub', pg_temp.probe_uuid(1, i), 'email', case when i = 1 then 'owner' else 'person-' || i end || '@auth-probe.invalid', 'email_verified', true), 'email'
from generate_series(1, 11) i;
create temp table probe_identities_before as
select id, to_jsonb(identity) original from auth.identities identity where user_id::text like 'd3980000%';
`;
const fixtureAssertions = `
do $$ begin
  if (select count(*) from public.organizations where id = pg_temp.probe_uuid(0, 1)) <> 1
    or (select count(*) from public.employees where organization_id = pg_temp.probe_uuid(0, 1)) <> 8
    or (select count(*) from auth.users where id::text like 'd3980000%') <> 11
    or (select count(*) from auth.identities where user_id::text like 'd3980000%') <> 11 then
    raise exception 'Reconciled Auth did not produce the complete tenant fixture';
  end if;
end $$;
`;
const preservedUsersAssertion = `
do $$ begin
  if exists(select 1 from probe_users_before before_row join auth.users u using (id) where before_row.original is distinct from to_jsonb(u)) then
    raise exception 'Reconciled Auth user or credentials were modified';
  end if;
end $$;
`;

async function loadDatabaseProbe(
  setupSql = "",
  assertionSql = "",
  retry = false,
) {
  if (
    integrationContainer &&
    !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(integrationContainer)
  ) {
    throw new Error(
      "DEMO_TEST_PSQL_CONTAINER must be an explicit container name",
    );
  }
  await loadDemoSeed({
    databaseUrl: integrationDatabaseUrl,
    resetAt,
    spawnImpl(command, args, options) {
      const child = integrationContainer
        ? spawn(
            "docker",
            ["exec", "-i", integrationContainer, "psql", ...args],
            options,
          )
        : spawn(command, args, options);
      const end = child.stdin.end.bind(child.stdin);
      child.stdin.end = (sql) => {
        const probeSql = sql
          .replaceAll("d3000000", "d3980000")
          .replaceAll("@workforce-demo.invalid", "@auth-probe.invalid");
        return end(
          probeHelpers +
            setupSql +
            probeSql +
            (retry ? probeSql : "") +
            assertionSql +
            "\nROLLBACK;\n",
        );
      };
      return child;
    },
  });
}

function processBoundary({ code = 0, stderr = "" } = {}) {
  const calls = [];
  const spawnImpl = (command, args, options) => {
    const child = new EventEmitter();
    const call = { command, args, options, sql: "" };
    calls.push(call);
    child.stderr = new PassThrough();
    child.stdout = new PassThrough();
    child.stdin = new Writable({
      write(chunk, _encoding, next) {
        call.sql += chunk.toString();
        next();
      },
      final(next) {
        next();
        queueMicrotask(() => {
          child.stderr.end(stderr);
          child.emit("close", code);
        });
      },
    });
    return child;
  };
  return { calls, spawnImpl };
}

test("rejects missing, malformed, and non-PostgreSQL URLs before starting psql", async () => {
  for (const value of [undefined, "not a url", "https://example.invalid/db"]) {
    await assert.rejects(
      loadDemoSeed({
        databaseUrl: value,
        resetAt,
        spawnImpl: () => assert.fail("must not spawn"),
      }),
      /DEMO_DATABASE_URL.*PostgreSQL/,
    );
  }
});

test("rejects invalid or ambiguous reset timestamps before starting psql", async () => {
  for (const value of [
    undefined,
    "today",
    "2026-12-03",
    "2026-02-30T00:00:00Z",
    "2026-12-03T24:00:00Z",
    "2026-12-03T20:59:00Z'; DROP TABLE auth.users;",
  ]) {
    await assert.rejects(
      loadDemoSeed({
        databaseUrl,
        resetAt: value,
        spawnImpl: () => assert.fail("must not spawn"),
      }),
      /DEMO_RESET_AT.*ISO/,
    );
  }
});

test("normalizes an explicitly zoned ISO timestamp to the same UTC instant", async () => {
  const { calls, spawnImpl } = processBoundary();
  await loadDemoSeed({
    databaseUrl,
    resetAt: "2026-12-03T23:59:00+03:00",
    spawnImpl,
  });
  assert.match(
    calls[0].sql,
    /set_config\('app\.demo_reset_at', '2026-12-03T20:59:00\.000Z', true\)/,
  );
});

test("runs the SQL with fail-fast and atomic transaction flags and a local reset timestamp", async () => {
  const { calls, spawnImpl } = processBoundary();
  await loadDemoSeed({ databaseUrl, resetAt, spawnImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, "psql");
  assert.ok(calls[0].args.includes("ON_ERROR_STOP=1"));
  assert.ok(calls[0].args.includes("--single-transaction"));
  assert.ok(calls[0].args.includes("--no-psqlrc"));
  assert.ok(calls[0].args.includes("--file=-"));
  assert.ok(calls[0].args.includes(`--dbname=${databaseUrl}`));
  assert.equal(calls[0].options.shell, false);
  assert.match(
    calls[0].sql,
    /set_config\('app\.demo_reset_at', '2026-12-03T20:59:00\.000Z', true\)/,
  );
});

test("allows repeated calls at the same reset timestamp", async () => {
  const { calls, spawnImpl } = processBoundary();
  await loadDemoSeed({ databaseUrl, resetAt, spawnImpl });
  await loadDemoSeed({ databaseUrl, resetAt, spawnImpl });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].sql, calls[1].sql);
  // Actual database duplicate-key safety is covered by demo_seed_test.sql and the two-load acceptance run.
});

test("surfaces SQL failure without exposing database credentials", async () => {
  const { spawnImpl } = processBoundary({
    code: 3,
    stderr: `ERROR: demo reset timestamp differs; full schema reset required (${databaseUrl}, password secret)`,
  });
  await assert.rejects(
    loadDemoSeed({ databaseUrl, resetAt, spawnImpl }),
    (error) =>
      /full schema reset required/.test(error.message) &&
      !error.message.includes("secret"),
  );
});

test("reports a missing psql executable", async () => {
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stderr = new PassThrough();
    child.stdout = new PassThrough();
    queueMicrotask(() =>
      child.emit(
        "error",
        Object.assign(new Error("spawn psql ENOENT"), { code: "ENOENT" }),
      ),
    );
    return child;
  };
  await assert.rejects(
    loadDemoSeed({ databaseUrl, resetAt, spawnImpl }),
    /psql.*ENOENT/,
  );
});

test("uses only the explicitly named container in optional local Docker mode", async () => {
  const prior = process.env.DEMO_PSQL_CONTAINER;
  try {
    process.env.DEMO_PSQL_CONTAINER = "supabase_db_calisan-yonetim2";
    const { calls, spawnImpl } = processBoundary();
    await loadDemoSeed({ databaseUrl, resetAt, spawnImpl });
    assert.equal(calls[0].command, "docker");
    assert.deepEqual(calls[0].args.slice(0, 4), [
      "exec",
      "-i",
      "supabase_db_calisan-yonetim2",
      "psql",
    ]);
    assert.ok(calls[0].args.includes(`--dbname=${databaseUrl}`));
    process.env.DEMO_PSQL_CONTAINER = "--privileged bad";
    await assert.rejects(
      loadDemoSeed({ databaseUrl, resetAt, spawnImpl }),
      /DEMO_PSQL_CONTAINER/,
    );
  } finally {
    if (prior === undefined) delete process.env.DEMO_PSQL_CONTAINER;
    else process.env.DEMO_PSQL_CONTAINER = prior;
  }
});

test(
  "database: consumes reconciled managed Auth users and preserves every user and identity field",
  { skip: !integrationDatabaseUrl },
  async () => {
    await loadDatabaseProbe(
      reconciledUsers + reconciledIdentities,
      fixtureAssertions +
        preservedUsersAssertion +
        `
    do $$ begin
      if exists(select 1 from probe_identities_before before_row join auth.identities identity using (id) where before_row.original is distinct from to_jsonb(identity)) then
        raise exception 'Reconciled Auth identity was modified';
      end if;
    end $$;
  `,
    );
  },
);

test(
  "database: creates missing email identities without changing reconciled credentials",
  { skip: !integrationDatabaseUrl },
  async () => {
    await loadDatabaseProbe(
      reconciledUsers,
      fixtureAssertions + preservedUsersAssertion,
    );
  },
);

test(
  "database: restores profiles after schema reset preserves Auth and safely retries",
  { skip: !integrationDatabaseUrl },
  async () => {
    await loadDatabaseProbe(
      reconciledUsers +
        reconciledIdentities +
        `
      delete from public.profiles where id::text like 'd3980000%';
      `,
      fixtureAssertions +
        preservedUsersAssertion +
        `
      do $$ begin
        if (select count(*) from public.profiles where id::text like 'd3980000%') <> 11 then
          raise exception 'Schema reset profiles were not restored';
        end if;
        if (select display_name from public.profiles where id = pg_temp.probe_uuid(1, 1)) <> 'Deniz Yılmaz' then
          raise exception 'Restored profile has an unexpected display name';
        end if;
      end $$;
      `,
      true,
    );
  },
);

test(
  "database: preserves existing reconciled profiles byte-for-byte",
  { skip: !integrationDatabaseUrl },
  async () => {
    await loadDatabaseProbe(
      reconciledUsers +
        reconciledIdentities +
        `
      create temp table probe_profiles_before as
      select id, to_jsonb(p) original from public.profiles p where id::text like 'd3980000%';
      `,
      fixtureAssertions +
        `
      do $$ begin
        if exists(select 1 from probe_profiles_before b join public.profiles p using (id) where b.original is distinct from to_jsonb(p)) then
          raise exception 'Existing profile was overwritten';
        end if;
      end $$;
      `,
    );
  },
);

test(
  "database: direct seed still creates managed Auth users when none are reconciled",
  { skip: !integrationDatabaseUrl },
  async () => {
    await loadDatabaseProbe("", fixtureAssertions);
  },
);

for (const [label, mutation] of [
  ["unmanaged Auth ID", "raw_app_meta_data = '{}'::jsonb"],
  [
    "another organization's Auth ID",
    "raw_app_meta_data = jsonb_build_object('demo_managed', true, 'demo_organization_id', 'unrelated-organization')",
  ],
  ["Auth ID with another email", "email = 'unrelated@auth-probe.invalid'"],
]) {
  test(
    `database: rejects ${label} collisions`,
    { skip: !integrationDatabaseUrl },
    async () => {
      await assert.rejects(
        loadDatabaseProbe(
          reconciledUsers +
            `update auth.users set ${mutation} where id = pg_temp.probe_uuid(1, 1);`,
        ),
        /Reserved demo Auth user is not the expected managed identity/,
      );
    },
  );
}

test(
  "database: rejects a reserved email belonging to another Auth ID",
  { skip: !integrationDatabaseUrl },
  async () => {
    await assert.rejects(
      loadDatabaseProbe(`
    insert into auth.users (id, email) values (pg_temp.probe_uuid(1, 99), 'owner@auth-probe.invalid');
  `),
      /Reserved demo email belongs to another Auth user/,
    );
  },
);

test(
  "database: rejects an email identity linked to another Auth user",
  { skip: !integrationDatabaseUrl },
  async () => {
    await assert.rejects(
      loadDatabaseProbe(
        reconciledUsers +
          reconciledIdentities +
          `
    update auth.identities set user_id = pg_temp.probe_uuid(1, 2) where provider_id = pg_temp.probe_uuid(1, 1)::text;
  `,
      ),
      /Reserved demo email identity does not match the managed Auth user/,
    );
  },
);
