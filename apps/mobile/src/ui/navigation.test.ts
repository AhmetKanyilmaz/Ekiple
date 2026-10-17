import { describe, expect, it } from "vitest";

import {
  getHeaderActionAccessibilityState,
  isPrimaryMobileTab,
  getTabAccessibilityState,
  mobileTabs,
} from "./navigation";

describe("mobile navigation", () => {
  it("keeps five primary tabs in task order", () => {
    expect(mobileTabs.map((item) => item.id)).toEqual([
      "home",
      "shifts",
      "history",
      "requests",
      "profile",
    ]);
  });

  it("marks only the active tab selected", () => {
    expect(getTabAccessibilityState("home", "home")).toEqual({
      selected: true,
    });
    expect(getTabAccessibilityState("home", "history")).toEqual({
      selected: false,
    });
  });

  it("marks the matching header action selected without adding it to bottom tabs", () => {
    expect(mobileTabs.map((item) => item.id)).not.toContain("notifications");
    expect(
      getHeaderActionAccessibilityState("notifications", "notifications"),
    ).toEqual({ selected: true });
    expect(getHeaderActionAccessibilityState("home", "notifications")).toEqual({
      selected: false,
    });
  });

  it("keeps announcements in secondary navigation", () => {
    expect(isPrimaryMobileTab("announcements")).toBe(false);
    expect(mobileTabs).toHaveLength(5);
  });
});
