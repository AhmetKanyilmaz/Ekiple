import "server-only";

import { ApiProblem } from "../api/problem";
import { getDemoEnvironment } from "../env/server";

export type DemoOperation =
  | "registration"
  | "organization.bootstrap"
  | "organization.delete"
  | "owner.credentials"
  | "owner.account.delete"
  | "owner.membership.remove"
  | "invite.deliver"
  | "push.deliver"
  | "employee.mutate"
  | "branch.mutate"
  | "manager.mutate"
  | "shift.mutate"
  | "leave.mutate"
  | "correction.mutate"
  | "document.mutate"
  | "announcement.mutate"
  | "qr.mutate"
  | "report.mutate";

export type DemoPolicy = { enabled: boolean; shared: boolean };
type DemoActor = { targetUserId?: string; remainingOwnerCount?: number };

export function getDemoPolicy(): DemoPolicy {
  const { DEMO_MODE } = getDemoEnvironment();
  return { enabled: DEMO_MODE, shared: DEMO_MODE };
}

export function assertDemoOperationAllowed(
  operation: DemoOperation,
  actor: DemoActor = {},
): void {
  const environment = getDemoEnvironment();
  if (!environment.DEMO_MODE) return;

  if (operation === "registration" || operation === "organization.bootstrap") {
    throw new ApiProblem("REGISTRATION_DISABLED", 403);
  }
  const sharedOwner =
    !actor.targetUserId ||
    actor.targetUserId === environment.DEMO_OWNER_USER_ID;
  if (
    operation === "organization.delete" ||
    operation === "invite.deliver" ||
    operation === "push.deliver" ||
    ((operation === "owner.credentials" ||
      operation === "owner.account.delete") &&
      sharedOwner) ||
    (operation === "owner.membership.remove" &&
      (sharedOwner ||
        !actor.remainingOwnerCount ||
        actor.remainingOwnerCount < 1))
  ) {
    throw new ApiProblem("FORBIDDEN", 403);
  }
}
