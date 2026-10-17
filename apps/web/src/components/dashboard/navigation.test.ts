import { describe, expect, it } from "vitest";

import { getDashboardNavigation } from "./navigation";

describe("dashboard announcement navigation", () => {
  it("shows announcement management to owners and managers only", () => {
    expect(getDashboardNavigation("OWNER")).toContainEqual({
      id: "announcements",
      href: "/dashboard/announcements",
      label: "Duyurular",
    });
    expect(getDashboardNavigation("MANAGER")).toContainEqual({
      id: "announcements",
      href: "/dashboard/announcements",
      label: "Duyurular",
    });
    expect(
      getDashboardNavigation("EMPLOYEE").some(
        (item) => item.id === "announcements",
      ),
    ).toBe(false);
  });
});
