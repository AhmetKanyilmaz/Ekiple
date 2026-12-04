import assert from "node:assert/strict";
import test from "node:test";

import { readDemoResetConfig } from "./config.mjs";
import { reconcileDemoAuth } from "./reconcile-auth.mjs";
import { demoEnvironment } from "./test-support.mjs";

const config = readDemoResetConfig(demoEnvironment());
const organizationId = "d3000000-0000-4000-8000-000000000001";
const ownerId = "d3000000-0000-4000-8000-000000001001";
const managed = { demo_managed: true, demo_organization_id: organizationId };

function authBoundary(initial = [], { failure, wrongId = false } = {}) {
  const users = new Map(
    initial.map((user) => [user.id, structuredClone(user)]),
  );
  const mutations = [];
  const pages = [];
  const result = (method, user) => {
    if (failure === method)
      return { data: { user: null }, error: new Error(config.ownerPassword) };
    return { data: { user: structuredClone(user) }, error: null };
  };
  const admin = {
    async listUsers({ page, perPage }) {
      pages.push(page);
      if (failure === "list")
        return { data: { users: [] }, error: new Error(config.serviceRoleKey) };
      return {
        data: {
          users: [...users.values()].slice(
            (page - 1) * perPage,
            page * perPage,
          ),
          aud: "authenticated",
          nextPage: null,
          lastPage: 0,
          total: users.size,
        },
        error: null,
      };
    },
    async createUser(attributes) {
      mutations.push(["create", attributes]);
      const user = {
        ...attributes,
        id: wrongId ? "wrong-id" : attributes.id,
        aud: "authenticated",
        created_at: "2026-12-04T00:00:00Z",
      };
      if (!failure) users.set(user.id, user);
      return result("create", user);
    },
    async updateUserById(id, attributes) {
      mutations.push(["update", id, attributes]);
      const user = { ...users.get(id), ...attributes, id };
      if (!failure) users.set(id, user);
      return result("update", user);
    },
    async deleteUser(id) {
      mutations.push(["delete", id]);
      const user = users.get(id);
      if (!failure) users.delete(id);
      return result("delete", user);
    },
  };
  return { client: { auth: { admin } }, users, mutations, pages };
}

test("creates all eleven fixed identities with confirmed emails, active state and both management markers", async () => {
  const fake = authBoundary();
  await reconcileDemoAuth(config, fake.client);
  assert.equal(fake.users.size, 11);
  const owner = fake.users.get(ownerId);
  assert.equal(owner.email, "owner@workforce-demo.invalid");
  assert.equal(owner.password, config.ownerPassword);
  assert.equal(owner.user_metadata.display_name, "Deniz Yılmaz");
  const person = fake.users.get("d3000000-0000-4000-8000-000000001011");
  assert.equal(person.email, "person-11@workforce-demo.invalid");
  assert.notEqual(person.password, owner.password);
  for (const user of fake.users.values()) {
    assert.deepEqual(user.app_metadata, {
      ...managed,
      provider: "email",
      providers: ["email"],
    });
    assert.equal(user.email_confirm, true);
    assert.equal(user.ban_duration, "none");
    assert.equal(user.role, "authenticated");
    assert.ok(user.password.length >= 20);
  }
});

test("restores managed users and removes extra managed users, with identical results on rerun", async () => {
  const fake = authBoundary([
    {
      id: ownerId,
      email: "changed@workforce-demo.invalid",
      app_metadata: managed,
      password: "changed",
    },
    {
      id: "extra",
      email: "owner@workforce-demo.invalid",
      app_metadata: managed,
    },
  ]);
  await reconcileDemoAuth(config, fake.client);
  assert.equal(fake.users.has("extra"), false);
  assert.equal(fake.users.get(ownerId).password, config.ownerPassword);
  const baseline = structuredClone([...fake.users.values()]);
  await reconcileDemoAuth(config, fake.client);
  assert.deepEqual([...fake.users.values()], baseline);
});

test("scans every Auth page before making changes and preserves unrelated users", async () => {
  const initial = Array.from({ length: 100 }, (_, i) => ({
    id: `extra-${i}`,
    email: `extra-${i}@demo.invalid`,
    app_metadata: managed,
  }));
  initial.push({
    id: "unrelated",
    email: "real@example.com",
    app_metadata: {},
  });
  const fake = authBoundary(initial);
  await assert.rejects(
    reconcileDemoAuth(config, fake.client),
    /unmanaged|unrelated/i,
  );
  assert.deepEqual(fake.pages, [1, 2]);
  assert.equal(fake.mutations.length, 0);
  assert.equal(fake.users.size, 101);
});

test("fails closed for reserved untagged IDs and another organization's markers", async () => {
  for (const app_metadata of [
    {},
    { demo_managed: "true" },
    { ...managed, demo_organization_id: "another-org" },
  ]) {
    const fake = authBoundary([
      { id: ownerId, email: config.ownerEmail, app_metadata },
    ]);
    await assert.rejects(reconcileDemoAuth(config, fake.client));
    assert.equal(fake.mutations.length, 0);
  }
});

test("rejects a hand-built config before any Auth call", async () => {
  await assert.rejects(reconcileDemoAuth({ ...config }, {}), /validated/);
});

test("fails immediately and hides credentials for every Auth error", async () => {
  for (const failure of ["list", "create", "update", "delete"]) {
    const initial =
      failure === "update"
        ? [{ id: ownerId, app_metadata: managed }]
        : failure === "delete"
          ? [{ id: "extra", app_metadata: managed }]
          : [];
    const fake = authBoundary(initial, { failure });
    await assert.rejects(reconcileDemoAuth(config, fake.client), (error) => {
      assert.equal(error.message.includes(config.ownerPassword), false);
      assert.equal(error.message.includes(config.serviceRoleKey), false);
      assert.equal(error.cause, undefined);
      return /Auth/.test(error.message);
    });
    assert.ok(fake.mutations.length <= 1);
  }
  const fake = authBoundary([], { wrongId: true });
  await assert.rejects(reconcileDemoAuth(config, fake.client), /Auth/);
});
