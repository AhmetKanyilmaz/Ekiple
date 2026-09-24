import { expect, it } from "vitest";

import { getMotionTiming } from "./motion";

it("removes duration and offset when reduced motion is enabled", () => {
  expect(getMotionTiming(true)).toEqual({ duration: 0, offset: 0 });
  expect(getMotionTiming(false)).toEqual({ duration: 180, offset: 8 });
});
