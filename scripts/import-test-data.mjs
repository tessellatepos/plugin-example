// Loads test-data/catalog.csv into a running v2 backend through the catalog
// import endpoint. Signs in as the DEV_SEED owner, prints item, variation and
// category counts before and after, and dry-runs the file first. It writes
// nothing when the dry run reports errors.
//
//   BACKEND_URL=http://localhost:3000 node scripts/import-test-data.mjs [file] [--force]
//
// A backend started with DEV_SEED=true already loads the same demo catalog, so
// this script does nothing when the catalog already has items. Pass --force to
// import anyway (rows match existing items by name, so nothing is duplicated).

// Env: BACKEND_URL (default http://localhost:3000), ADMIN_USERNAME (admin),
// ADMIN_PASSWORD (password). Needs Node 18 or later for fetch.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginDir = path.resolve(here, "..");
const BACKEND_URL = (
    process.env.BACKEND_URL ?? "http://localhost:3000"
).replace(/\/$/, "");
const USERNAME = process.env.ADMIN_USERNAME ?? "admin";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "password";
const args = process.argv.slice(2);
const force = args.includes("--force");
const file =
    args.find((a) => !a.startsWith("--")) ??
    path.join(pluginDir, "test-data", "catalog.csv");

async function signIn() {
    const res = await fetch(`${BACKEND_URL}/api/v1/auth/sign-in/username`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: USERNAME, password: PASSWORD }),
    });
    const token = res.headers.get("set-auth-token");
    if (!res.ok || !token) {
        throw new Error(
            `sign-in failed (${res.status}); is DEV_SEED=true on the backend?`,
        );
    }
    return token;
}

async function json(res) {
    const text = await res.text();
    try {
        return JSON.parse(text);
    } catch {
        return { raw: text.slice(0, 200) };
    }
}

/** Counts items and variations by paging the catalog read endpoint. */
async function counts(token) {
    const headers = { Authorization: `Bearer ${token}` };
    let items = 0;
    let variations = 0;
    for (let offset = 0; ; offset += 200) {
        const page = await json(
            await fetch(
                `${BACKEND_URL}/api/v1/catalog/items?archived=all&limit=200&offset=${offset}`,
                { headers },
            ),
        );
        if (!Array.isArray(page.items))
            throw new Error(
                `catalog read failed: ${JSON.stringify(page).slice(0, 200)}`,
            );
        items += page.items.length;
        variations += page.items.reduce(
            (n, item) => n + (item.variations?.length ?? 0),
            0,
        );
        if (page.items.length < 200) break;
    }
    const cats = await json(
        await fetch(`${BACKEND_URL}/api/v1/catalog/categories`, { headers }),
    );
    const categories = Array.isArray(cats)
        ? cats.length
        : (cats.categories?.length ?? 0);
    return { items, variations, categories };
}

function show(label, c) {
    console.log(
        `${label}: ${c.items} items, ${c.variations} variations, ${c.categories} categories`,
    );
}

async function importCsv(token, csv, dryRun) {
    const res = await fetch(
        `${BACKEND_URL}/api/v1/catalog/import?dryRun=${dryRun}`,
        {
            method: "POST",
            headers: {
                "Content-Type": "text/csv",
                Authorization: `Bearer ${token}`,
            },
            body: csv,
        },
    );
    return { status: res.status, report: await json(res) };
}

const token = await signIn();
const csv = await readFile(file, "utf8");
console.log(`importing ${file} into ${BACKEND_URL}`);
const existing = await counts(token);
show("before", existing);
if (existing.items > 0 && !force) {
    console.log(
        "catalog already has items (DEV_SEED loads this demo catalog on first start): nothing imported. Use --force to import anyway.",
    );
    process.exit(0);
}

const dry = await importCsv(token, csv, true);
if (!dry.report.summary) {
    console.error(
        `dry run failed (${dry.status}): ${JSON.stringify(dry.report).slice(0, 300)}`,
    );
    process.exit(1);
}
const { summary } = dry.report;
console.log(
    `dry run: ${summary.rows} rows, ${summary.errors} rejected, would create ${summary.itemsCreated} items and ${summary.variationsCreated} variations, ${summary.categoriesCreated} categories, update ${summary.itemsUpdated} items`,
);
const rejected = dry.report.rows.filter((r) => r.status === "error");
for (const r of rejected.slice(0, 20)) {
    console.error(
        `  line ${r.line}: ${r.errors.map((e) => `${e.path} ${e.message}`).join("; ")}`,
    );
}
if (summary.errors > 0) {
    console.error("nothing written: fix the rejected rows and run again");
    process.exit(1);
}

const applied = await importCsv(token, csv, false);
if (!applied.report.applied) {
    console.error(
        `import not applied (${applied.status}): ${JSON.stringify(applied.report.summary ?? applied.report).slice(0, 300)}`,
    );
    process.exit(1);
}
show("after", await counts(token));
console.log(
    `applied: ${applied.report.summary.itemsCreated} items, ${applied.report.summary.variationsCreated} variations created`,
);
