// Server entry for the signin-example plugin. It adds two sign-in methods:
//
//   1. OIDC ("Sign in with Example SSO"): declared here, configured by the
//      owner in Settings -> Sign-in methods. The host wires it into better-auth.
//   2. PIN ("Sign in with PIN"): a better-auth plugin this file builds, with
//      its own endpoints. A demonstration; read README.md before using it.
//
// Plugins contribute sign-in methods only. Sessions, cookies and user records
// stay with the host.
import {
    defineAuthProvider,
    type ServerPlugin,
} from "@tessellatepos/plugin-sdk/server";
import {
    APIError,
    createAuthEndpoint,
    sessionMiddleware,
} from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { PinAttemptLimiter } from "./src/attempts.ts";
import { isValidPin, PIN_PROVIDER_ID } from "./src/pin.ts";
import { pinAllowedForRole, resolveExampleAccess } from "./src/policy.ts";

// better-auth keeps credentials in its account table. The PIN hash lives in
// an account row with this providerId, keyed by the user id, so no new table
// is needed.
const PIN_ACCOUNT_PROVIDER = "signin-example-pin";

const limiter = new PinAttemptLimiter();

/** The host's `role` column. better-auth's user type leaves it out. */
function roleOf(user: object): unknown {
    return (user as { role?: unknown }).role;
}

const pinPlugin = {
    id: PIN_PROVIDER_ID,
    endpoints: {
        // POST /api/v1/auth/pin/sign-in  { email, pin }
        signInWithPin: createAuthEndpoint(
            "/pin/sign-in",
            { method: "POST" },
            async (ctx) => {
                const body = (ctx.body ?? {}) as {
                    email?: unknown;
                    pin?: unknown;
                };
                const email =
                    typeof body.email === "string"
                        ? body.email.trim().toLowerCase()
                        : "";
                const pin = body.pin;
                if (!email || !isValidPin(pin)) {
                    throw new APIError("BAD_REQUEST", {
                        message: "Enter your email and a 4 to 8 digit PIN",
                    });
                }

                // Counted per email, whether or not the account exists, so a
                // reply never shows whether an email is registered.
                const now = Date.now();
                if (!limiter.check(email, now).allowed) {
                    throw new APIError("TOO_MANY_REQUESTS", {
                        message: "Too many attempts. Try again in 15 minutes.",
                    });
                }

                const found = await ctx.context.internalAdapter.findUserByEmail(
                    email,
                    { includeAccounts: true },
                );
                const credential = found?.accounts.find(
                    (a) => a.providerId === PIN_ACCOUNT_PROVIDER,
                );
                const user = found?.user;
                const ok =
                    !!user &&
                    !!credential?.password &&
                    pinAllowedForRole(roleOf(user)) &&
                    (await ctx.context.password.verify({
                        hash: credential.password,
                        password: pin,
                    }));
                if (!user || !ok) {
                    limiter.fail(email, now);
                    throw new APIError("UNAUTHORIZED", {
                        message: "Sign-in failed",
                    });
                }

                limiter.reset(email);
                const session = await ctx.context.internalAdapter.createSession(
                    user.id,
                    false,
                );
                await setSessionCookie(ctx, { session, user });
                return ctx.json({
                    token: session.token,
                    user: { id: user.id, email: user.email, name: user.name },
                });
            },
        ),

        // POST /api/v1/auth/pin/set  { pin }   (needs a signed-in session)
        setPin: createAuthEndpoint(
            "/pin/set",
            { method: "POST", use: [sessionMiddleware] },
            async (ctx) => {
                const body = (ctx.body ?? {}) as { pin?: unknown };
                if (!isValidPin(body.pin)) {
                    throw new APIError("BAD_REQUEST", {
                        message: "PIN must be 4 to 8 digits",
                    });
                }
                const { user } = ctx.context.session;
                if (!pinAllowedForRole(roleOf(user))) {
                    throw new APIError("FORBIDDEN", {
                        message: "Owner accounts cannot use PIN sign-in",
                    });
                }

                const password = await ctx.context.password.hash(body.pin);
                const accounts = await ctx.context.internalAdapter.findAccounts(
                    user.id,
                );
                const existing = accounts.find(
                    (a) => a.providerId === PIN_ACCOUNT_PROVIDER,
                );
                if (existing) {
                    await ctx.context.internalAdapter.updateAccount(
                        existing.id,
                        { password },
                    );
                } else {
                    await ctx.context.internalAdapter.createAccount({
                        userId: user.id,
                        providerId: PIN_ACCOUNT_PROVIDER,
                        accountId: user.id,
                        password,
                    });
                }
                return ctx.json({ ok: true });
            },
        ),
    },
};

export default function register(plugin: ServerPlugin) {
    plugin.register(
        "auth",
        defineAuthProvider({
            id: "signin-example-oidc",
            label: "Sign in with Example SSO",
            // The plugin declares the shape only. The owner enters the
            // discovery URL and client credentials in Settings.
            oidc: {
                discoveryUrl: "",
                clientId: "",
                clientSecret: "",
                scopes: ["openid", "email", "profile"],
            },
            resolveAccess: resolveExampleAccess,
        }),
    );

    plugin.register(
        "auth",
        defineAuthProvider({
            id: PIN_PROVIDER_ID,
            label: "Sign in with PIN",
            betterAuthPlugin: pinPlugin,
        }),
    );
}
