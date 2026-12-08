// Converts the v1 demo catalog (one CSV per table, exported from the old
// schema) into one CSV in the v2 catalog import format, test-data/catalog.csv.
//
//   node scripts/convert-test-data.ts [source-dir] [output-file]
//
// Defaults: source-dir = test-data, output-file = test-data/catalog.csv.
// The old per-table files were removed once this ran. To reproduce the output,
// restore them from git first:
//
//   mkdir -p /tmp/v1-test-data
//   git archive 1c7571a test-data | tar -x -C /tmp/v1-test-data
//   node scripts/convert-test-data.ts /tmp/v1-test-data/test-data
//
// Decisions (see README.md "Demo catalog"):
// - price_money.amount is minor units (Square's convention): 100 CAD is 1.00.
// - Every item sells at the seeded "Test Store" (DEV_SEED). The old Square
//   location ids mean nothing in v2, so they are not carried over.
// - Images, track_inventory, display_name and label_color have no column in
//   the v2 CSV import, so they are dropped.
// - Each variation is one row. An empty variation name becomes "Regular", the
//   importer's default, so rows with no name are written with an empty cell.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const STORE_NAME = "Test Store";
const HEADER = [
    "item name",
    "variation name",
    "sku",
    "upc",
    "price",
    "currency",
    "category",
    "locations",
    "taxable",
    "archived",
];

type Row = Record<string, string>;

/** RFC 4180 parser: quoted fields, doubled quotes, commas and newlines inside quotes. */
function parseCsv(text: string): Row[] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"' && text[i + 1] === '"') {
                cell += '"';
                i++;
            } else if (ch === '"') {
                quoted = false;
            } else {
                cell += ch;
            }
        } else if (ch === '"') {
            quoted = true;
        } else if (ch === ",") {
            row.push(cell);
            cell = "";
        } else if (ch === "\n" || ch === "\r") {
            if (ch === "\r" && text[i + 1] === "\n") i++;
            row.push(cell);
            rows.push(row);
            row = [];
            cell = "";
        } else {
            cell += ch;
        }
    }
    if (cell !== "" || row.length > 0) {
        row.push(cell);
        rows.push(row);
    }
    const [head, ...body] = rows;
    return body
        .filter((r) => r.some((c) => c !== ""))
        .map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

function readTable(dir: string, name: string): Row[] {
    return parseCsv(readFileSync(path.join(dir, name), "utf8"));
}

/** Minor units (cents) to the decimal text the importer reads, e.g. 1005 to "10.05". */
function centsToDollarsText(cents: bigint): string {
    const whole = cents / 100n;
    const frac = (cents % 100n).toString().padStart(2, "0");
    return `${whole}.${frac}`;
}

/** Quotes a cell only when the CSV syntax needs it. */
function cell(value: string): string {
    return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function main() {
    const [sourceArg, outputArg] = process.argv.slice(2);
    const source = sourceArg ?? "test-data";
    const output = outputArg ?? path.join("test-data", "catalog.csv");

    const items = readTable(source, "tessellate_catalog_items.csv");
    const variations = readTable(
        source,
        "tessellate_catalog_item_variations.csv",
    );
    const categories = readTable(source, "tessellate_catalog_categories.csv");
    const itemCategories = readTable(
        source,
        "tessellate_catalog_item_categories.csv",
    );

    const categoryName = new Map(categories.map((c) => [c.id, c.name]));
    for (const c of categories) {
        if (c.parent_category_id) {
            throw new Error(
                `category "${c.name}" has a parent; the converter only handles top-level categories`,
            );
        }
        if (/[>;]/.test(c.name)) {
            throw new Error(`category name "${c.name}" contains ">" or ";"`);
        }
    }

    const itemCats = new Map<string, string[]>();
    for (const link of itemCategories) {
        const name = categoryName.get(link.category_id);
        if (!name) {
            throw new Error(`unknown category id ${link.category_id}`);
        }
        itemCats.set(link.item_id, [
            ...(itemCats.get(link.item_id) ?? []),
            name,
        ]);
    }

    const byItem = new Map<string, Row[]>();
    for (const v of variations) {
        byItem.set(v.item_id, [...(byItem.get(v.item_id) ?? []), v]);
    }

    const lines: string[] = [HEADER.join(",")];
    let rows = 0;
    for (const item of items) {
        const taxable = item.is_taxable === "true" ? "true" : "false";
        const archived = item.is_archived === "true" ? "true" : "false";
        const category = (itemCats.get(item.id) ?? []).join(";");
        const itemVariations = (byItem.get(item.id) ?? []).sort(
            (a, b) => Number(a.ordinal) - Number(b.ordinal),
        );
        // An item with no variation rows still needs one row to exist.
        const rowsForItem = itemVariations.length ? itemVariations : [null];
        for (const v of rowsForItem) {
            let price = "";
            let currency = "";
            if (v?.price_money) {
                const money = JSON.parse(v.price_money) as {
                    amount: string;
                    currency: string;
                };
                price = centsToDollarsText(BigInt(money.amount));
                currency = money.currency;
            }
            const values = [
                item.name,
                v?.name ?? "",
                v?.sku ?? "",
                v?.upc ?? "",
                price,
                currency,
                category,
                STORE_NAME,
                taxable,
                archived,
            ];
            lines.push(values.map(cell).join(","));
            rows++;
        }
    }

    writeFileSync(output, lines.join("\n") + "\n");
    console.log(`wrote ${rows} rows for ${items.length} items to ${output}`);
}

main();
