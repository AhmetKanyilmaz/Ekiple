import { createHmac } from "node:crypto";

import { createDemoClient } from "./client.mjs";
import { assertDemoResetConfig } from "./config.mjs";

const organizationId = "d3000000-0000-4000-8000-000000000001";
const names = [
  "Deniz Yılmaz",
  "Ece Kaya",
  "Mert Demir",
  "Elif Aydın",
  "Can Arslan",
  "Selin Aksoy",
  "Burak Çelik",
  "Zeynep Şahin",
  "Emre Koç",
  "Derya Yıldız",
  "Onur Güneş",
];

/** Restore the fixed seed identities using Auth Admin only, never Auth SQL. */
export async function reconcileDemoAuth(config, client) {
  assertDemoResetConfig(config);
  try {
    const admin = (client ?? createDemoClient(config)).auth.admin;
    const users = [];
    // Inventory first: an unmanaged account on any page prevents all mutations.
    for (let page = 1; ; page++) {
      const { data, error } = await admin.listUsers({ page, perPage: 100 });
      if (error || !Array.isArray(data?.users)) throw new Error();
      users.push(...data.users);
      if (data.users.length < 100) break;
    }
    if (
      users.some(
        (user) =>
          user.app_metadata?.demo_managed !== true ||
          user.app_metadata?.demo_organization_id !== organizationId,
      )
    ) {
      throw new Error("unmanaged");
    }
    const fixtures = names.map((name, index) => ({
      id: `d3000000-0000-4000-8000-${String(1001 + index).padStart(12, "0")}`,
      email:
        index === 0
          ? config.ownerEmail
          : `person-${index + 1}@workforce-demo.invalid`,
      name,
    }));
    const ids = new Set(fixtures.map((fixture) => fixture.id));
    // Clear managed extras first, including any that occupy a reserved email.
    for (const user of users) {
      if (!ids.has(user.id)) {
        const { error } = await admin.deleteUser(user.id);
        if (error) throw new Error();
      }
    }
    const existing = new Map(users.map((user) => [user.id, user]));
    const finalEmails = new Set(fixtures.map((fixture) => fixture.email));
    const occupiedEmails = new Set(
      users.map((user) => user.email?.toLowerCase()),
    );
    // Release final addresses held by the wrong fixed user before restoring any
    // fixture. This breaks swaps/cycles without touching credentials. A retry
    // skips users already staged, since their temporary email is not a final one.
    for (const fixture of fixtures) {
      const email = existing.get(fixture.id)?.email?.toLowerCase();
      if (!finalEmails.has(email) || email === fixture.email) continue;
      let suffix = 0;
      let temporaryEmail;
      do {
        temporaryEmail = `reset-${fixture.id}${suffix ? `-${suffix}` : ""}@workforce-demo.invalid`;
        suffix++;
      } while (occupiedEmails.has(temporaryEmail));
      occupiedEmails.add(temporaryEmail);
      const { data, error } = await admin.updateUserById(fixture.id, {
        email: temporaryEmail,
        email_confirm: true,
      });
      if (
        error ||
        data?.user?.id !== fixture.id ||
        data.user.email !== temporaryEmail ||
        data.user.app_metadata?.demo_managed !== true ||
        data.user.app_metadata?.demo_organization_id !== organizationId
      )
        throw new Error();
    }
    for (const fixture of fixtures) {
      const attributes = {
        email: fixture.email,
        password:
          fixture.id === fixtures[0].id
            ? config.ownerPassword
            : createHmac("sha256", config.ownerPassword)
                .update(`demo-user:${fixture.id}`)
                .digest("hex"),
        email_confirm: true,
        ban_duration: "none",
        role: "authenticated",
        app_metadata: {
          provider: "email",
          providers: ["email"],
          demo_managed: true,
          demo_organization_id: organizationId,
        },
        user_metadata: { display_name: fixture.name },
      };
      const { data, error } = existing.has(fixture.id)
        ? await admin.updateUserById(fixture.id, attributes)
        : await admin.createUser({ id: fixture.id, ...attributes });
      if (
        error ||
        data?.user?.id !== fixture.id ||
        data.user.email !== fixture.email ||
        data.user.app_metadata?.demo_managed !== true ||
        data.user.app_metadata?.demo_organization_id !== organizationId
      )
        throw new Error();
    }
  } catch (error) {
    // Do not attach upstream exceptions: they may contain credentials or headers.
    throw new Error(
      error?.message === "unmanaged"
        ? "Demo Auth contains unmanaged or unrelated users; refusing changes."
        : "Demo Auth reconciliation failed.",
    );
  }
}
