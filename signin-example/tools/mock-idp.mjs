// A throwaway OpenID Connect provider for trying the OIDC method locally.
// It is not an IdP: /authorize approves every request at once, and the
// identity it returns is whatever was last set with POST /__identity.
// Never run it anywhere that matters.
//
//   node tools/mock-idp.mjs            # serves http://localhost:4400
//   curl -X POST localhost:4400/__identity \
//     -H 'Content-Type: application/json' \
//     -d '{"sub":"1","email":"pat@example.com","email_verified":true}'
import http from "node:http";

const PORT = 4400;
const BASE = `http://localhost:${PORT}`;
let identity = {
    sub: "mock-1",
    email: "new.hire@example.com",
    email_verified: true,
    name: "New Hire",
};
const codes = new Map();

const json = (res, status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
};

http.createServer(async (req, res) => {
    const url = new URL(req.url, BASE);
    let body = "";
    for await (const chunk of req) body += chunk;

    if (url.pathname === "/.well-known/openid-configuration") {
        return json(res, 200, {
            issuer: BASE,
            authorization_endpoint: `${BASE}/authorize`,
            token_endpoint: `${BASE}/token`,
            userinfo_endpoint: `${BASE}/userinfo`,
            jwks_uri: `${BASE}/jwks`,
            response_types_supported: ["code"],
            subject_types_supported: ["public"],
            id_token_signing_alg_values_supported: ["RS256"],
            code_challenge_methods_supported: ["S256"],
            scopes_supported: ["openid", "email", "profile"],
        });
    }
    if (url.pathname === "/__identity" && req.method === "POST") {
        identity = JSON.parse(body);
        return json(res, 200, { identity });
    }
    if (url.pathname === "/authorize") {
        const code = `code-${codes.size + 1}`;
        codes.set(code, { ...identity });
        const redirect = new URL(url.searchParams.get("redirect_uri"));
        redirect.searchParams.set("code", code);
        redirect.searchParams.set("state", url.searchParams.get("state") ?? "");
        res.writeHead(302, { location: redirect.toString() });
        return res.end();
    }
    if (url.pathname === "/token" && req.method === "POST") {
        const code = new URLSearchParams(body).get("code");
        if (!codes.has(code)) return json(res, 400, { error: "invalid_grant" });
        return json(res, 200, {
            access_token: `at-${code}`,
            token_type: "Bearer",
            expires_in: 3600,
            scope: "openid email profile",
        });
    }
    if (url.pathname === "/userinfo") {
        const token = (req.headers.authorization ?? "").replace("Bearer ", "");
        const who = codes.get(token.replace("at-", ""));
        if (!who) return json(res, 401, { error: "invalid_token" });
        return json(res, 200, who);
    }
    json(res, 404, { error: "not_found" });
}).listen(PORT, () => console.log(`mock OIDC provider on ${BASE}`));
