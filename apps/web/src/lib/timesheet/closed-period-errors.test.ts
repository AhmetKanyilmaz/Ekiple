import { describe, expect, it } from "vitest";

import { mapAttendanceCommandError } from "../attendance/service";
import { mapCorrectionError } from "../correction/service";
import { mapLeaveError } from "../leave/service";
import { mapWorkforceCommandError } from "../workforce/employee";

describe("closed timesheet period errors", () => {
  it.each([
    mapWorkforceCommandError,
    mapCorrectionError,
    mapLeaveError,
    mapAttendanceCommandError,
  ])("maps the stable database marker to a 409 response", (mapper) => {
    const error = mapper({ code: "P0001", message: "PERIOD_CLOSED" });
    expect(error.code).toBe("PERIOD_CLOSED");
    expect(error.status).toBe(409);
  });
});
