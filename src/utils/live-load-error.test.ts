import { expect, test } from "vitest";
import { classifyLiveLoadError } from "./live-load-error";

test("classifyLiveLoadError returns null when there is no error", () => {
  expect(classifyLiveLoadError(null)).toBeNull();
  expect(classifyLiveLoadError(undefined)).toBeNull();
  expect(classifyLiveLoadError("")).toBeNull();
});

test("classifyLiveLoadError marks the owner-or-follower gate as unauthorized", () => {
  expect(classifyLiveLoadError("Not authorized to view this workout")).toBe(
    "unauthorized",
  );
  expect(classifyLiveLoadError("NOT AUTHORIZED")).toBe("unauthorized");
  expect(
    classifyLiveLoadError("Error: not authorized to view this workout"),
  ).toBe("unauthorized");
});

test("classifyLiveLoadError marks any other failure as generic", () => {
  expect(classifyLiveLoadError("Network error")).toBe("generic");
  expect(classifyLiveLoadError("Failed to load workout")).toBe("generic");
  expect(classifyLiveLoadError("unauthorizedx")).toBe("generic");
});
