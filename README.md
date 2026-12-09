# loyalty-sidebar: example Tessellate plugin

A reference plugin that uses every extension point the plugin SDK offers. It
runs a simple loyalty program: it previews points in the cart, awards them
once an order is paid, and keeps a ledger in its own database table.

Copy this directory to start a new plugin.

## Layout

```
package.json         Plugin manifest (name, main, engines.tessellate, permissions)
index.ts             Server entry, runs inside the backend: tables, API routes, hooks, events
src/client.tsx       Client entry: registers a React component per UI mount point
src/mounts/          One component per mount point (see the table below)
src/loyalty.ts       Points rule and API types, shared by the server and client
src/usePluginApi.ts  Hook for calling this plugin's own API routes
src/styles.ts        Inline styles for the components
dist/                Build output: index.js (server) and client.js (browser)
docker-compose.yml   Full stack (redis, postgres, backend, frontend) with this plugin mounted
scripts/             convert-test-data.ts (v1 export to v2 CSV) and import-test-data.mjs (load it)
test-data/catalog.csv  Demo catalog in the v2 catalog import format
signin-example/      Second plugin: two sign-in methods (OIDC and PIN), its own manifest and README
```

## What each piece shows

| Where | Extension point | Example |
|---|---|---|
| `index.ts` | Database mount | `ledger` table, provisioned as `loyalty-sidebar-ledger` |
| `index.ts` | API mounts | `GET /api/ledger`, `GET /api/summary`, `GET /api/customers/:customerId/summary`, `POST /api/orders/:orderId/award` |
| `index.ts` | Hook `beforeOrderCreate` | Blocks orders with no line items (returns `{ ok: false, reason }`) |
| `index.ts` | Event `paymentCompleted` | Logs each completed payment |
| `LoyaltySidebar.tsx` | `CART_SIDEBAR` | Reads `context.cart.getTotal()` for a live points preview |
| `CheckoutFooter.tsx` | `CHECKOUT_FOOTER` | Reads `context.cart.getItems()` and `context.order.discounts` |
| `ReceiptPoints.tsx` | `RECEIPT_EXTRA` | POSTs to the plugin's own route to award points for `context.order.completedOrder` |
| `SettingsCard.tsx` | `SETTINGS_TAB` | Fetches `/api/summary`; `context.navigate()` opens the plugin page |
| `DashboardWidget.tsx` | `DASHBOARD_WIDGET` | Fetches `/api/summary` for the dashboard card; links to the ledger page |
| `CustomerPanel.tsx` | `CUSTOMER_PANEL` | Points for `context.customer`, from `/api/customers/:customerId/summary` |
| `LedgerPage.tsx` | `PAGE` | Index page at `/plugins/loyalty-sidebar` listing ledger rows, with the customer for each |
| `CustomersPage.tsx` | `PAGE` | Customers subpage at `/plugins/loyalty-sidebar/customers` |

The award route reads the order's `customerId` from the host, checks it with
`ctx.getCustomer()` (this needs the `CUSTOMER` permission in the manifest), and
stores only the id in the `customer_id` column of the ledger. Walk-in sales
store `NULL`. If the order's customer no longer exists, the route returns 409
and awards nothing.

The ledger table gains `customer_id` in this version. The host creates tables
with `CREATE TABLE IF NOT EXISTS`, so a database that already has
`loyalty-sidebar-ledger` needs the column added by hand:

```sql
ALTER TABLE "loyalty-sidebar-ledger" ADD COLUMN customer_id varchar(64);
```

The award route only takes an order id. The server re-reads the order through
`ctx.getOrder()` and works out the points itself, so the client can't inflate
them. A unique `order_id` column makes repeat calls return the existing row.

The `CUSTOMER_PANEL` mount is registered, but the frontend on `feat/v2` does
not render it yet and does not put `customer` in the plugin context, so the
panel stays hidden until the host does. The award still works, because it reads
the order on the server.

One route is also exposed to API credentials through the gateway:
`GET /customers/:customerId/summary` declares a `gateway` descriptor with the
scope `plugin:loyalty-sidebar:read`, so a credential holding that scope can call
`/gateway/v1/plugins/loyalty-sidebar/api/customers/<id>/summary`. The other routes
have no descriptor and stay internal. The descriptor needs `zod` (a dependency
here, resolved from the backend at runtime).

Two sign-in methods live in `signin-example/`, in their own folder with their
own manifest. See `signin-example/README.md`.

## Build it

Install and build from the monorepo workspace. `@tessellatepos/plugin-sdk` and
`@tessellatepos/sdk` resolve to the workspace packages at `0.0.2-alpha` (the
npm release of that version does not have everything these plugins use). Build
`sdk/` and `plugin-sdk/` first (`pnpm build` in each). Then, in this folder:

```sh
pnpm install --config.link-workspace-packages=true
pnpm build                  # writes dist/index.js + dist/client.js
pnpm typecheck
pnpm lint
```

The flag matters: without it pnpm looks for `@tessellatepos/sdk@0.0.2-alpha` on
npm and fails with `ERR_PNPM_NO_MATCHING_VERSION`.

The build is configured by `tessellatePlugin()` from
`@tessellatepos/plugin-sdk/vite`; one `vite build` produces both files. Build
`signin-example/` the same way (`pnpm build` in that folder).

## Run it with the local provider (no Square)

This is the path verified end to end. You need Postgres and Redis (the repo
root `docker-compose.yml` has both) and the backend and frontend built from
`feat/v2`.

1. Install both plugins into the backend. The folder name must match the
   plugin's `name`, and the backend reads `plugins/` from its working
   directory:

   ```sh
   cd backend
   mkdir -p plugins/loyalty-sidebar plugins/signin-example
   cp ../plugin/package.json plugins/loyalty-sidebar/
   cp -r ../plugin/dist plugins/loyalty-sidebar/
   cp ../plugin/signin-example/package.json plugins/signin-example/
   cp -r ../plugin/signin-example/dist plugins/signin-example/
   ```

2. Start the backend with the local provider and the dev seed:

   ```sh
   PROVIDER=local DEV_SEED=true \
   DATABASE_URL=postgres://user:pass@localhost:5432/tessellate \
   REDIS_URL=redis://localhost:6379/0 \
   TOKEN_ENCRYPTION_KEY=$(openssl rand -base64 32) \
   BETTER_AUTH_SECRET=$(openssl rand -hex 32) \
   pnpm dev
   ```

   `DEV_SEED=true` creates the owner `admin` / `password`, a "Test Store"
   location with a till, and loads the demo catalog (see "Demo catalog").
   It refuses to run when `PUBLIC_URL` is set. The log should say
   `Activated plugin "loyalty-sidebar"` and `Activated plugin "signin-example"`.
   Restart the backend after changing a plugin's manifest or `dist/index.js`.

3. Start the frontend (`pnpm exec react-router dev --host` in `frontend/`) and
   sign in as `admin` / `password`.

### Try the loyalty plugin

- **Dashboard** shows a "Loyalty" card (`DASHBOARD_WIDGET`) with points and
  order counts, and **Settings** shows a "Loyalty program" card.
- Open the till's storefront at `/storefront/<device id>` (`GET /api/v1/config/storefronts`
  lists the id as `deviceId`), add items
  and the cart sidebar shows a points preview. **Checkout** repeats it before
  you pick Cash.
- Pay cash. The receipt is meant to show "Awarded N points", and the ledger
  page (`/plugins/loyalty-sidebar`) lists the order as a walk-in sale.
- With a customer, the frontend has no customer picker yet, so use the API:

  ```sh
  # sign in and keep the token
  TOKEN=$(curl -s -D - -o /dev/null -H 'Content-Type: application/json' \
    -H 'Origin: http://localhost:5173' -X POST localhost:3000/api/v1/auth/sign-in/username \
    -d '{"username":"admin","password":"password"}' | grep -i '^set-auth-token' | cut -d' ' -f2 | tr -d '\r')
  AUTH="Authorization: Bearer $TOKEN"; JSON='Content-Type: application/json'

  CUSTOMER=$(curl -s -X POST localhost:3000/api/v1/customers -H "$AUTH" -H "$JSON" \
    -d '{"given_name":"Ada","family_name":"Lovelace","email":"ada@example.com"}' | jq -r .id)
  # an order for that customer: any catalog variation, at your location id
  # (GET /api/v1/locations, GET /api/v1/catalog/items)
  ORDER=$(curl -s -X POST localhost:3000/api/v1/orders/create -H "$AUTH" -H "$JSON" \
    -d '{"locationId":"<location id>","discounts":[],"customerId":"'$CUSTOMER'","lineItems":[...]}' | jq -r .id)
  curl -X POST localhost:3000/api/v1/orders/$ORDER/pay-cash -H "$AUTH" -H "$JSON" -d '{"amountTendered":"1000"}'
  curl -X POST localhost:3000/plugins/loyalty-sidebar/api/orders/$ORDER/award -H "$AUTH"
  curl localhost:3000/plugins/loyalty-sidebar/api/customers/$CUSTOMER/summary -H "$AUTH"
  ```

  The ledger page then shows the customer's id on that row. (Copy a
  `lineItems` entry from the storefront's `POST /api/v1/orders/create` request
  in the browser's network tab.)

Known gap in the host, not in the plugins: the customer panel mount is not
rendered, because the web app has no way to attach a customer to a cart yet.
The customer award route works when called as above.

### Try the sign-in plugin

See `signin-example/README.md`. In short: create a cashier
(`POST /api/v1/users`), switch on **Sign in with PIN** in Settings or with
`PUT /api/v1/auth-providers/signin-example-pin {"enabled":true}`, have the
cashier set a PIN, then use the PIN pad on the login screen. Five wrong PINs for
one email lock it for 15 minutes.

### Docker

`docker-compose.yml` runs the stack from published images and mounts only
`loyalty-sidebar`. It was not run as part of this refresh. The default backend
image tag predates v2; set `TESSELLATE_BACKEND_IMAGE` to a v2 image to use it.

Try the API directly (these routes need a signed-in session or bearer token):

```sh
curl -H "Authorization: Bearer $TOKEN" localhost:3000/plugins/loyalty-sidebar/api/summary
curl -H "Authorization: Bearer $TOKEN" localhost:3000/plugins/loyalty-sidebar/api/ledger
```

Try the gateway route. Create a credential in Settings (or
`POST /api/v1/credentials` with `"scopes":["plugin:loyalty-sidebar:read"]` and
`"location_ids":["<a location id>"]`; the response carries `client_id` and
`client_secret`, shown once), then:

```sh
curl -u "$CLIENT_ID:$CLIENT_SECRET" \
  localhost:3000/gateway/v1/plugins/loyalty-sidebar/api/customers/$CUSTOMER/summary
```

A credential without that scope gets 403 `missing_scope`; the plugin's other
routes return 404 through the gateway.

## Demo catalog

`DEV_SEED=true` already loads a demo catalog (`backend/src/seed/demo-catalog.csv`:
31 items, 33 variations, 4 categories, sold at "Test Store") the first time the
backend starts with an empty catalog. **For this walkthrough, use that and do
nothing else.** The storefront shows real item names and prices and cash orders
complete with no Square connection.

`test-data/catalog.csv` is the same file, kept here so the plugin repo stands
alone. Use `pnpm import:test-data` only when the backend is running with an
owner but no catalog (for example, `DEV_SEED` was off, or you emptied the
catalog):

```sh
BACKEND_URL=http://localhost:3000 ADMIN_USERNAME=admin ADMIN_PASSWORD=password \
  pnpm import:test-data
```

The script signs in as the owner, prints item, variation and category counts
before and after, and **does nothing if the catalog already has items**, so it
cannot duplicate the seeded catalog. `pnpm import:test-data --force` imports
anyway; rows match existing items by name, so a forced re-import updates the
same 31 items rather than adding more. It dry-runs first and writes nothing if
any row is rejected.

The CSV came from the v1 per-table export. Decisions made in converting it:

- Prices were in minor units (`amount` 100 CAD became `1.00`).
- Old Square location ids mean nothing in v2, so every item is sold at
  "Test Store".
- Images, inventory tracking, display names and label colours have no column in
  the v2 import, so they were dropped. Items had no SKUs or UPCs.
- Empty variation names import as "Regular", the importer's default.

To regenerate it, restore the old files from git and run the converter:

```sh
mkdir -p /tmp/v1-test-data
git archive 1c7571a test-data | tar -x -C /tmp/v1-test-data
node scripts/convert-test-data.ts /tmp/v1-test-data/test-data
```

## Releasing

Pushing a version tag publishes an installable release
(`.github/workflows/release.yml`):

```sh
npm version minor          # bumps package.json and creates the v0.2.0 tag
git push --follow-tags
```

The workflow checks the tag matches `package.json`, builds, and attaches
`<name>-<version>.zip` (just `package.json` and `dist/`) plus `SHA256SUMS` to
a GitHub release. A Tessellate owner installs it by pasting the release URL.

Turn on **Immutable releases** in the repository settings once. A published
release's tag and files then can't be changed, which is what lets the host
pin an install to it. Never move or reuse a tag; hosts refuse a tag that no
longer matches what they installed.

## How the host loads a plugin

1. At startup the backend scans `plugins/*/package.json`. A manifest needs
   `name`, `version`, `main`, `engines.tessellate`, and `tessellate.permissions`.
   A plugin with an invalid manifest is skipped.
2. It `import()`s `main` (`dist/index.js`) and calls its default export with a
   `Plugin`. The backend then provisions tables and registers routes under
   `/plugins/<name>/`.
3. The frontend asks `GET /api/v1/plugins-discovery`, `import()`s each plugin's
   `dist/client.js`, and calls its default export with a `FrontendPlugin`.
4. Each component is rendered at its mount point inside an error boundary,
   with a `PluginContext` built from the host's stores.

## Rules for plugin code

- **Import only from `@tessellatepos/plugin-sdk` and `@tessellatepos/sdk`.**
  Never import from the frontend or the backend.
- **React and the SDKs come from the host.** `tessellatePlugin()` doesn't
  bundle `react`, `react/jsx-runtime`, `@tessellatepos/sdk` or
  `@tessellatepos/plugin-sdk` into `client.js`; imports of them use the
  frontend's own copies at runtime. (A second copy of React would make every
  hook throw.) If the frontend runs an older SDK that lacks an export your
  plugin uses, the browser console warns which one is missing.
- **Style inline.** The host's Tailwind build only includes classes the host
  itself uses, so plugin class names may not exist.
- **Don't return bigints from API handlers.** Responses are sent as JSON,
  which can't encode `bigint`, so convert `Money.amount` to a number or
  string first.
