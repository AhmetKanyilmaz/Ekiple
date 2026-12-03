import { expect, it } from "vitest";

import { ApiProblem } from "../api/problem";

import { shouldRedirectDashboardAccess } from "./dashboard-access";

it("redirects only authentication and membership access failures", () => {
  expect(
    shouldRedirectDashboardAccess(new ApiProblem("AUTH_REQUIRED", 401)),
  ).toBe(true);
  expect(
    shouldRedirectDashboardAccess(new ApiProblem("MEMBERSHIP_INACTIVE", 403)),
  ).toBe(true);
  expect(
    shouldRedirectDashboardAccess(new ApiProblem("INTERNAL_ERROR", 500)),
  ).toBe(false);
});
