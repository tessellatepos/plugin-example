# signin-example: sign-in methods for Tessellate

An example plugin that adds two sign-in methods to the login screen. It shows
the `AUTH` permission, the `AuthProvider` interface, and an `AUTH_METHOD`
component. It is a reference, not a production login system.

| Method | Declared as | What the plugin supplies |
|---|---|---|
| Sign in with Example SSO | `oidc` (declarative) | Only the shape. The owner enters the discovery URL and client credentials in Settings. `resolveAccess` maps a verified `@example.com` email to `cashier` and denies everything else. |
| Sign in with PIN | `betterAuthPlugin` | A better-auth plugin with two endpoints and a PIN pad (`AUTH_METHOD`) on the login screen. |

Both methods are off until the owner enables them. The OIDC method also needs
credentials. The PIN method needs no settings.

## Files

```
package.json        Manifest: permissions ["AUTH"], authRoles ["cashier"], engines.tessellate
index.ts            Server entry: registers both auth providers and the PIN endpoints
src/policy.ts       resolveAccess for the OIDC method, and the owner rule for PIN
src/attempts.ts     Failed-PIN counter per email (in memory)
src/pin.ts          PIN format and the PIN provider id
src/client.tsx      Client entry: registers the PIN pad at AUTH_METHOD
src/mounts/PinPad.tsx
test/               Unit tests (node:test) for policy, PIN format and attempt limits
tools/mock-idp.mjs  Local stand-in OIDC provider for trying the OIDC method
```

## Build and install

This build resolves `@tessellatepos/plugin-sdk` and `@tessellatepos/sdk` at
`0.0.2-alpha` from the monorepo workspace, not from npm. The npm release of
`0.0.2-alpha` does not have the auth or dashboard mounts this plugin uses. Build
it inside the workspace, with both SDKs built first (`pnpm build` in `sdk/` and
`plugin-sdk/`). Then, from this folder:

```sh
pnpm build                  # writes dist/index.js and dist/client.js
pnpm test                   # unit tests (node:test)
```

Copy the manifest and build output into a backend's plugins folder. The folder
name must match the `name` in `package.json`:

```sh
mkdir -p backend/plugins/signin-example
cp package.json backend/plugins/signin-example/
cp -r dist backend/plugins/signin-example/
```

Restart the backend. The log should say `Activated plugin "signin-example"`.

## Enable the methods

1. Sign in as the owner and open **Settings → Sign-in methods**. Both methods
   are listed.
2. **Sign in with PIN**: switch it on. The PIN pad appears on the login screen.
3. **Sign in with Example SSO**: enter the discovery URL
   (`https://<idp>/.well-known/openid-configuration`), client id and client
   secret, then switch it on. The button appears on the login screen once it
   is enabled and configured.

The login screen shows nothing for a method until the owner enables it.

## Enrol a PIN

A PIN belongs to one signed-in user. A user sets their own, and it does not
go through the owner. Owners cannot set one (see below). With a password
session as the cashier:

```sh
TOKEN=$(curl -s -D - -o /dev/null -H 'Content-Type: application/json' \
  -X POST localhost:3000/api/v1/auth/sign-in/username \
  -d '{"username":"pat","password":"..."}' | grep -i '^set-auth-token' | cut -d' ' -f2 | tr -d '\r')
curl -X POST localhost:3000/api/v1/auth/pin/set \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"pin":"4321"}'
```

Then sign in on the login screen with the email address and PIN. Or use the
endpoint directly:

```sh
curl -X POST localhost:3000/api/v1/auth/pin/sign-in \
  -H 'Content-Type: application/json' -d '{"email":"pat@example.com","pin":"4321"}'
```

## Trying the OIDC method locally

`tools/mock-idp.mjs` is a stand-in provider on `http://localhost:4400`. It
approves every sign-in and returns the identity you set:

```sh
node tools/mock-idp.mjs
# in Settings: discovery URL http://localhost:4400/.well-known/openid-configuration
#              client id and secret: anything non-empty
curl -X POST localhost:4400/__identity -H 'Content-Type: application/json' \
  -d '{"sub":"1","email":"new.hire@example.com","email_verified":true}'
```

Then press **Sign in with Example SSO**. A verified `@example.com` email creates
a user with the `cashier` role. Any other email gets an access-denied reply.

The backend must know its own public origin for the redirect back to work. In
development, set `BETTER_AUTH_URL` to the frontend's origin (for example
`http://localhost:5173`), so the callback goes through the Vite proxy. Without
it, the provider sends the browser back to the backend's own port.

## What the host guarantees, and what this example still has to get right

- The `AUTH` permission is required. Without it, the plugin fails to load with
  a clear error.
- `resolveAccess` can only grant roles listed in `authRoles`. `owner` is never
  granted. A `deny`, a throw, or a timeout refuses the login.
- Roles come from `resolveAccess` on the OIDC path only.

## Security caveats (read before using any of this)

This is a demonstration. Do not use it for real staff sign-in as is.

- **A PIN is a weak secret.** 4 to 8 digits can be guessed. The limit here is 5
  failed attempts per email per 15 minutes, which is a counter in memory. It
  resets on restart and is per backend process. It does not limit attempts
  across many emails, and it does not limit by IP. Put a rate limit in front of
  `/api/v1/auth/pin/sign-in` for a real deployment.
- **PINs are hashed** with better-auth's password hashing, the same as
  passwords. They are stored in the account table under the provider id
  `signin-example-pin`.
- **Owners cannot use the PIN method**, and the plugin refuses to set a PIN for
  an owner. Owner accounts stay on password and OIDC.
- **The PIN method does not go through `resolveAccess`.** It only signs in users
  who already exist, so it cannot create users or grant roles. The user keeps
  whatever role they already hold.
- **Timing.** A missing email returns before the hash check, so it takes less
  time than a wrong PIN. Add a dummy hash check before a real rollout.
- **The OIDC client secret** is entered in Settings. The host encrypts it
  before it is stored. The plugin never sees it in its code.
- **The mock IdP** approves everything. Do not run it on a shared network.
