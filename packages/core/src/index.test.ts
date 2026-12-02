import { expect, test } from "vitest";
import { FEATURE_STATES, progressSegments } from "./index";

test("progress fills one segment per state after not started", () => {
  expect(FEATURE_STATES.map(progressSegments)).toEqual([0, 1, 2, 3, 4]);
});
