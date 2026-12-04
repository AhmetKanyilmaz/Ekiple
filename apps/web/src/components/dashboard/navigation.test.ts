import { describe, expect, it } from "vitest";

import { getDashboardNavigation, isDashboardRouteActive } from "./navigation";

describe("dashboard navigation", () => {
  it("keeps employee navigation scoped to overview and notifications", () => {
    expect(getDashboardNavigation("EMPLOYEE").map((item) => item.id)).toEqual([
      "overview",
      "notifications",
    ]);
  });

  it("gives managers the operational navigation while server authorization still controls writes", () => {
    const ids = getDashboardNavigation("MANAGER").map((item) => item.id);

    expect(ids.slice(0, 2)).toEqual(["overview", "operations"]);
    expect(ids).toContain("branches");
    expect(ids).toContain("employees");
    expect(ids).toContain("schedule");
    expect(ids).toContain("documents");
  });

  it("shows the operations center to owners and managers but not employees", () => {
    const operationsItem = {
      id: "operations",
      href: "/dashboard/operations",
      label: "Operasyon merkezi",
    };

    expect(getDashboardNavigation("OWNER")).toContainEqual(operationsItem);
    expect(getDashboardNavigation("MANAGER")).toContainEqual(operationsItem);
    expect(getDashboardNavigation("EMPLOYEE")).not.toContainEqual(
      operationsItem,
    );
  });

  it("matches nested routes but not sibling prefixes", () => {
    expect(
      isDashboardRouteActive("/dashboard/reports", "/dashboard/reports"),
    ).toBe(true);
    expect(
      isDashboardRouteActive(
        "/dashboard/reports/monthly",
        "/dashboard/reports",
      ),
    ).toBe(true);
    expect(
      isDashboardRouteActive("/dashboard/reporting", "/dashboard/reports"),
    ).toBe(false);
  });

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

  it("shows document management to owners and managers only", () => {
    expect(getDashboardNavigation("OWNER")).toContainEqual({
      id: "documents",
      href: "/dashboard/documents",
      label: "Belgeler",
    });
    expect(getDashboardNavigation("MANAGER")).toContainEqual({
      id: "documents",
      href: "/dashboard/documents",
      label: "Belgeler",
    });
    expect(
      getDashboardNavigation("EMPLOYEE").some(
        (item) => item.id === "documents",
      ),
    ).toBe(false);
  });

  it("shows installation connection settings to owners only", () => {
    expect(getDashboardNavigation("OWNER")).toContainEqual({
      id: "installation",
      href: "/dashboard/installation",
      label: "Mobil bağlantı",
    });
    expect(
      getDashboardNavigation("MANAGER").some(
        (item) => item.id === "installation",
      ),
    ).toBe(false);
    expect(
      getDashboardNavigation("EMPLOYEE").some(
        (item) => item.id === "installation",
      ),
    ).toBe(false);
  });
});
