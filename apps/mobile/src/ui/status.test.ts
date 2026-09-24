import { expect, it } from "vitest";

import { toneForStatus } from "./status";

it("maps workflow statuses to consistent semantic tones", () => {
  expect(toneForStatus("APPROVED")).toBe("success");
  expect(toneForStatus("PENDING")).toBe("warning");
  expect(toneForStatus("REJECTED")).toBe("danger");
  expect(toneForStatus("MISSING_CHECKOUT")).toBe("danger");
});
