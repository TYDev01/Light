import { expect, it } from "vitest";
import { createLimiter } from "@/lib/rate-limit";

it("blocks an address after too many wrong tries, then lets it back in", () => {
  const limiter = createLimiter(3);
  for (let i = 0; i < 3; i++) { expect(limiter.blocked("a", 0)).toBe(false); limiter.fail("a", 0); }
  expect(limiter.blocked("a", 1)).toBe(true);
  expect(limiter.blocked("b", 1)).toBe(false);
  expect(limiter.blocked("a", 15 * 60_000)).toBe(false);
  limiter.fail("a", 15 * 60_000);
  expect(limiter.blocked("a", 15 * 60_000 + 1)).toBe(false);
});
