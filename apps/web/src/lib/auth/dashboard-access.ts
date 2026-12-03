import { ApiProblem } from "../api/problem";

const dashboardAccessCodes = new Set([
  "AUTH_INVALID",
  "AUTH_REQUIRED",
  "MEMBERSHIP_INACTIVE",
  "MEMBERSHIP_NOT_FOUND",
  "ORGANIZATION_INACTIVE",
]);

export function shouldRedirectDashboardAccess(error: unknown) {
  return error instanceof ApiProblem && dashboardAccessCodes.has(error.code);
}
