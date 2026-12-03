import { expect, it } from "vitest";

import { isLeaveSuccessMessage } from "./leave-presentation";

it("treats a successful leave cancellation as a success message", () => {
  expect(isLeaveSuccessMessage("İzin talebi iptal edildi.")).toBe(true);
});
