import { test } from "node:test";
import assert from "node:assert/strict";
import { pinAllowedForRole, resolveExampleAccess } from "../src/policy.ts";
import { isValidPin } from "../src/pin.ts";

const profile = (over: Record<string, unknown> = {}) =>
    ({
        provider: "signin-example-oidc",
        subject: "sub-1",
        email: "pat@example.com",
        email_verified: true,
        raw: {},
        ...over,
    }) as Parameters<typeof resolveExampleAccess>[0];

test("a verified email on the allowed domain gets cashier only", () => {
    assert.deepEqual(resolveExampleAccess(profile()), { roles: ["cashier"] });
});

test("the domain match ignores case", () => {
    assert.deepEqual(
        resolveExampleAccess(profile({ email: "Pat@EXAMPLE.com" })),
        { roles: ["cashier"] },
    );
});

test("an unverified email is denied even on the allowed domain", () => {
    assert.ok(
        "deny" in resolveExampleAccess(profile({ email_verified: false })),
    );
    assert.ok(
        "deny" in resolveExampleAccess(profile({ email_verified: undefined })),
    );
});

test("another domain is denied", () => {
    assert.ok(
        "deny" in resolveExampleAccess(profile({ email: "pat@evil.test" })),
    );
    // A lookalike suffix must not pass.
    assert.ok(
        "deny" in
            resolveExampleAccess(
                profile({ email: "pat@example.com.evil.test" }),
            ),
    );
});

test("a profile with no email is denied", () => {
    assert.ok("deny" in resolveExampleAccess(profile({ email: undefined })));
});

test("owner is never allowed to use the PIN method", () => {
    assert.equal(pinAllowedForRole("owner"), false);
    assert.equal(pinAllowedForRole("cashier,owner"), false);
    assert.equal(pinAllowedForRole("manager"), true);
    assert.equal(pinAllowedForRole("cashier"), true);
});

test("PINs are 4 to 8 digits", () => {
    assert.equal(isValidPin("1234"), true);
    assert.equal(isValidPin("12345678"), true);
    assert.equal(isValidPin("123"), false);
    assert.equal(isValidPin("123456789"), false);
    assert.equal(isValidPin("12a4"), false);
    assert.equal(isValidPin(1234), false);
    assert.equal(isValidPin(undefined), false);
});
