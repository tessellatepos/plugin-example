import { test } from "node:test";
import assert from "node:assert/strict";
import { PinAttemptLimiter } from "../src/attempts.ts";

const MIN = 60_000;

test("allows attempts until the limit, then locks for the window", () => {
    const limiter = new PinAttemptLimiter(3, 15 * MIN);
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) {
        assert.equal(limiter.check("a@example.com", t0).allowed, true);
        limiter.fail("a@example.com", t0);
    }
    const locked = limiter.check("a@example.com", t0 + MIN);
    assert.equal(locked.allowed, false);
    assert.equal(locked.retryAfterMs, 14 * MIN);
});

test("the lock lifts when the window ends", () => {
    const limiter = new PinAttemptLimiter(2, 15 * MIN);
    const t0 = 0;
    limiter.fail("k", t0);
    limiter.fail("k", t0);
    assert.equal(limiter.check("k", t0 + 15 * MIN - 1).allowed, false);
    assert.equal(limiter.check("k", t0 + 15 * MIN).allowed, true);
});

test("a success clears the count", () => {
    const limiter = new PinAttemptLimiter(2, 15 * MIN);
    limiter.fail("k", 0);
    limiter.fail("k", 0);
    limiter.reset("k");
    assert.equal(limiter.check("k", 1).allowed, true);
});

test("keys are counted separately", () => {
    const limiter = new PinAttemptLimiter(1, 15 * MIN);
    limiter.fail("a", 0);
    assert.equal(limiter.check("a", 1).allowed, false);
    assert.equal(limiter.check("b", 1).allowed, true);
});
