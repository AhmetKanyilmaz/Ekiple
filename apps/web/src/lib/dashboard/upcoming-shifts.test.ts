import { expect, it } from "vitest";

import { filterUpcomingShifts } from "./upcoming-shifts";

it("excludes shifts that have already started from the upcoming list", () => {
  const shifts = [
    { id: "past", planned_start_at: "2026-10-08T08:00:00.000Z" },
    { id: "now", planned_start_at: "2026-10-08T09:00:00.000Z" },
    { id: "future", planned_start_at: "2026-10-08T10:00:00.000Z" },
  ];

  expect(
    filterUpcomingShifts(shifts, new Date("2026-10-08T09:00:00.000Z")),
  ).toEqual([shifts[1], shifts[2]]);
});
