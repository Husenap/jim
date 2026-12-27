import { describe, expect, test } from "vitest";
import { isCacheableResponse } from "./asset-cache";

const js = { "content-type": "text/javascript" };

describe("isCacheableResponse freshness gating", () => {
  test("accepts immutable and positive max-age", () => {
    expect(
      isCacheableResponse({
        ...js,
        "cache-control": "public, max-age=31536000, immutable",
      }),
    ).toBe(true);
    expect(
      isCacheableResponse({ ...js, "cache-control": "public, max-age=14400" }),
    ).toBe(true);
    expect(isCacheableResponse({ ...js, "cache-control": "immutable" })).toBe(
      true,
    );
  });

  test("rejects no-store / no-cache / private regardless of freshness", () => {
    for (const cacheControl of [
      "no-store",
      "no-cache",
      "private, max-age=31536000, immutable",
    ]) {
      expect(
        isCacheableResponse({ ...js, "cache-control": cacheControl }),
      ).toBe(false);
    }
  });

  test("max-age=0 overrides immutable", () => {
    expect(
      isCacheableResponse({
        ...js,
        "cache-control": "public, max-age=0, immutable",
      }),
    ).toBe(false);
    expect(isCacheableResponse({ ...js, "cache-control": "max-age=0" })).toBe(
      false,
    );
  });

  test("rejects expires-only and missing directives", () => {
    expect(
      isCacheableResponse({
        ...js,
        expires: "Wed, 21 Oct 2099 07:28:00 GMT",
      }),
    ).toBe(false);
    expect(isCacheableResponse({ ...js })).toBe(false);
    expect(isCacheableResponse({ ...js, "cache-control": "public" })).toBe(
      false,
    );
  });

  test("tolerates whitespace around max-age =", () => {
    expect(
      isCacheableResponse({ ...js, "cache-control": "max-age = 3600" }),
    ).toBe(true);
  });

  test("is case-insensitive for directives", () => {
    expect(
      isCacheableResponse({
        ...js,
        "cache-control": "PUBLIC, MAX-AGE=31536000, IMMUTABLE",
      }),
    ).toBe(true);
    expect(isCacheableResponse({ ...js, "cache-control": "NO-CACHE" })).toBe(
      false,
    );
  });

  test("rejects s-max-age alone (only max-age counts)", () => {
    expect(
      isCacheableResponse({ ...js, "cache-control": "s-max-age=3600" }),
    ).toBe(false);
  });

  test("accepts css/javascript types, including charset suffixes", () => {
    for (const contentType of [
      "text/css",
      "application/javascript",
      "text/javascript; charset=utf-8",
    ]) {
      expect(
        isCacheableResponse({
          "content-type": contentType,
          "cache-control": "public, max-age=3600",
        }),
      ).toBe(true);
    }
    // Missing content-type: fresh but unidentified, so not cached.
    expect(
      isCacheableResponse({ "cache-control": "public, max-age=3600" }),
    ).toBe(false);
  });

  test("rejects non-static content types even when fresh", () => {
    expect(
      isCacheableResponse({
        "content-type": "text/html",
        "cache-control": "public, max-age=31536000, immutable",
      }),
    ).toBe(false);
    expect(
      isCacheableResponse({
        "content-type": "application/json",
        "cache-control": "public, max-age=31536000, immutable",
      }),
    ).toBe(false);
  });

  test("accepts font and image content types", () => {
    for (const contentType of [
      "font/woff2",
      "application/font-woff2",
      "image/webp",
    ]) {
      expect(
        isCacheableResponse({
          "content-type": contentType,
          "cache-control": "public, max-age=31536000, immutable",
        }),
      ).toBe(true);
    }
  });
});
