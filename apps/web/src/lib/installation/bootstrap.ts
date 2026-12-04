import "server-only";

import { createHash } from "node:crypto";
import {
  installationBootstrapSchema,
  type InstallationBootstrapInput,
} from "@workforce/contracts";

import { ApiProblem } from "@/lib/api/problem";
import { createAdminClient } from "@/lib/supabase/admin";

export type InstallationTokenPurpose = "initial" | "recovery";
export type BootstrapUser = { id: string; email: string };

export type BootstrapDependencies = {
  installationId: string;
  validateToken(tokenDigest: string): Promise<InstallationTokenPurpose>;
  findTaggedUser(
    email: string,
    tokenDigest: string,
    installationId: string,
    purpose: InstallationTokenPurpose,
  ): Promise<BootstrapUser | null>;
  createTaggedUser(input: {
    email: string;
    password: string;
    fullName: string;
    tokenDigest: string;
    installationId: string;
    purpose: InstallationTokenPurpose;
  }): Promise<BootstrapUser>;
  updateTaggedUser(
    userId: string,
    password: string,
    fullName: string,
  ): Promise<void>;
  completeOwner(
    tokenDigest: string,
    userId: string,
    organizationName: string,
  ): Promise<string>;
};

const genericSetupError = () => new ApiProblem("INTERNAL_ERROR", 500);
const invalidSetupError = () => new ApiProblem("INVALID_REQUEST", 400);
const tokenDigestHex = (token: string) => {
  const rawToken = Buffer.from(token, "base64url");
  if (rawToken.byteLength !== 32 || rawToken.toString("base64url") !== token) {
    throw invalidSetupError();
  }
  return createHash("sha256").update(rawToken).digest("hex");
};

export async function completeInstallationBootstrap(
  input: InstallationBootstrapInput | unknown,
  dependencies = createProductionDependencies(),
  expectedPurpose?: InstallationTokenPurpose,
): Promise<{ organizationId: string }> {
  const parsed = installationBootstrapSchema.parse(input);
  const digest = tokenDigestHex(parsed.token);

  try {
    const purpose = await dependencies.validateToken(digest);
    if (expectedPurpose && purpose !== expectedPurpose) {
      throw invalidSetupError();
    }

    const existing = await dependencies.findTaggedUser(
      parsed.email,
      digest,
      dependencies.installationId,
      purpose,
    );

    let user: BootstrapUser;
    if (existing) {
      user = existing;
      await dependencies.updateTaggedUser(
        user.id,
        parsed.password,
        parsed.fullName,
      );
    } else {
      user = await dependencies.createTaggedUser({
        email: parsed.email,
        password: parsed.password,
        fullName: parsed.fullName,
        tokenDigest: digest,
        installationId: dependencies.installationId,
        purpose,
      });
    }

    const organizationId = await dependencies.completeOwner(
      digest,
      user.id,
      parsed.organizationName,
    );
    return { organizationId };
  } catch (error) {
    if (error instanceof ApiProblem) throw error;
    throw genericSetupError();
  }
}

function createProductionDependencies(): BootstrapDependencies {
  const installationId = process.env.INSTALLATION_ID;
  if (
    !installationId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      installationId,
    )
  ) {
    throw genericSetupError();
  }

  const admin = createAdminClient();
  return {
    installationId,
    async validateToken(tokenDigest) {
      const { data, error } = await admin.rpc("validate_installation_token", {
        p_digest: `\\x${tokenDigest}`,
      });
      if (error || (data !== "initial" && data !== "recovery")) {
        throw invalidSetupError();
      }
      return data;
    },
    async findTaggedUser(email, tokenDigest, expectedInstallationId, purpose) {
      const perPage = 1000;
      for (let page = 1; page <= 1000; page += 1) {
        const { data, error } = await admin.auth.admin.listUsers({
          page,
          perPage,
        });
        if (error) throw genericSetupError();
        const user = data.users.find(
          (candidate) =>
            candidate.email?.toLowerCase() === email &&
            candidate.app_metadata?.installation_token_digest === tokenDigest &&
            candidate.app_metadata?.installation_id ===
              expectedInstallationId &&
            candidate.app_metadata?.installation_token_purpose === purpose,
        );
        if (user?.email)
          return { id: user.id, email: user.email.toLowerCase() };
        if (data.users.length < perPage) return null;
      }
      throw genericSetupError();
    },
    async createTaggedUser({
      email,
      password,
      fullName,
      tokenDigest,
      installationId: userInstallationId,
      purpose,
    }) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: fullName },
        app_metadata: {
          installation_id: userInstallationId,
          installation_token_digest: tokenDigest,
          installation_token_purpose: purpose,
        },
      });
      if (error || !data.user?.email) throw new ApiProblem("CONFLICT", 409);
      return { id: data.user.id, email: data.user.email.toLowerCase() };
    },
    async updateTaggedUser(userId, password, fullName) {
      const { error } = await admin.auth.admin.updateUserById(userId, {
        password,
        user_metadata: { display_name: fullName },
      });
      if (error) throw genericSetupError();
    },
    async completeOwner(tokenDigest, userId, organizationName) {
      const { data, error } = await admin.rpc("complete_initial_owner", {
        p_digest: `\\x${tokenDigest}`,
        p_user_id: userId,
        p_organization_name: organizationName,
      });
      if (error || typeof data !== "string") throw genericSetupError();
      return data;
    },
  };
}
