import { beforeEach, describe, expect, it } from "vitest";
import {
  checkRateLimit,
  resetRateLimitStore,
} from "@/lib/utils/rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("allows requests up to the limit and decrements remaining", () => {
    const windowMs = 60_000;
    const base = 1_000_000;

    const r1 = checkRateLimit("demo:create:1.2.3.4", 3, windowMs, base);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(2);
    expect(r1.retryAfterSeconds).toBe(0);

    const r2 = checkRateLimit("demo:create:1.2.3.4", 3, windowMs, base + 1000);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(1);

    const r3 = checkRateLimit("demo:create:1.2.3.4", 3, windowMs, base + 2000);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);

    const r4 = checkRateLimit("demo:create:1.2.3.4", 3, windowMs, base + 3000);
    expect(r4.allowed).toBe(false);
    expect(r4.remaining).toBe(0);
    expect(r4.resetAt).toBe(base + windowMs);
    expect(r4.retryAfterSeconds).toBe(57);
  });

  it("resets capacity as older timestamps slide out of the window", () => {
    const windowMs = 10_000;
    const base = 500_000;

    expect(checkRateLimit("demo:reset:s1", 2, windowMs, base).allowed).toBe(
      true,
    );
    expect(
      checkRateLimit("demo:reset:s1", 2, windowMs, base + 4_000).allowed,
    ).toBe(true);
    expect(
      checkRateLimit("demo:reset:s1", 2, windowMs, base + 9_999).allowed,
    ).toBe(false);

    // At base + 10_000, the first request (at base) has expired (cutoff = base)
    const reopened = checkRateLimit("demo:reset:s1", 2, windowMs, base + 10_000);
    expect(reopened.allowed).toBe(true);
    expect(reopened.remaining).toBe(0);

    // Next immediate request is still blocked until base + 14_000
    const blockedAgain = checkRateLimit(
      "demo:reset:s1",
      2,
      windowMs,
      base + 11_000,
    );
    expect(blockedAgain.allowed).toBe(false);
    expect(blockedAgain.retryAfterSeconds).toBe(3);

    // Full window elapsed past all previous requests -> full quota restored
    const fullyReset = checkRateLimit(
      "demo:reset:s1",
      2,
      windowMs,
      base + 30_000,
    );
    expect(fullyReset.allowed).toBe(true);
    expect(fullyReset.remaining).toBe(1);
  });

  it("isolates limits across distinct keys", () => {
    const windowMs = 60_000;
    const base = 2_000_000;

    expect(checkRateLimit("ip:a", 1, windowMs, base).allowed).toBe(true);
    expect(checkRateLimit("ip:a", 1, windowMs, base + 100).allowed).toBe(false);

    const otherKey = checkRateLimit("ip:b", 1, windowMs, base + 100);
    expect(otherKey.allowed).toBe(true);
    expect(otherKey.remaining).toBe(0);
  });
});
