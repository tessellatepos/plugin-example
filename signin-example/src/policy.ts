// The decisions this example makes, kept free of host imports so the tests
// can run them directly.
import type {
    AccessDecision,
    ExternalProfile,
} from "@tessellatepos/plugin-sdk/server";

/** The one email domain this example lets in. Change it for your own IdP. */
export const ALLOWED_EMAIL_DOMAIN = "example.com";

/** The role the OIDC method grants. It must be listed in `authRoles`. */
export const OIDC_ROLE = "cashier";

/**
 * `resolveAccess` for the OIDC method: a verified email on the allowed domain
 * gets the cashier role. Everything else is refused. The host also caps the
 * answer, and a throw here refuses the login too.
 */
export function resolveExampleAccess(profile: ExternalProfile): AccessDecision {
    if (profile.email_verified !== true) {
        return { deny: "Verify your email with the provider first" };
    }
    const domain = profile.email?.split("@")[1]?.toLowerCase();
    if (domain !== ALLOWED_EMAIL_DOMAIN) {
        return { deny: `Only @${ALLOWED_EMAIL_DOMAIN} accounts can sign in` };
    }
    return { roles: [OIDC_ROLE] };
}

/**
 * The PIN method never signs in an owner. A 4 to 8 digit PIN is far weaker
 * than a password, so an owner account stays on password and OIDC sign-in.
 * @param role the stored role, which may be a comma-separated list
 */
export function pinAllowedForRole(role: unknown): boolean {
    if (typeof role !== "string") return true;
    return !role
        .split(",")
        .map((r) => r.trim())
        .includes("owner");
}
