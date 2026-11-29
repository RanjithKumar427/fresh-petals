// Database records for a quoted range in src/data/productCatalog.ts, so each
// product can be listed by the storefront and edited in the admin.
//
//   node scripts/seed-range.mjs <range> [plan]    # report only (default)
//   node scripts/seed-range.mjs <range> apply     # add missing products, as DRAFTS
//   node scripts/seed-range.mjs <range> publish   # publish seeded drafts nobody has touched
//   node scripts/seed-range.mjs <range> rollback  # withdraw the seed
//   add --sql to print the SQL instead, --dry-run to run it and roll back.
//
// Ranges (RANGES below):
//   car         Car Decoration (docs/car-decoration.md); scripts/seed-car-decoration.mjs
//               is this with range "car", unchanged.
//   decoration  Fresh Flower Decoration (docs/flower-decoration.md). A design is
//               seeded only once its photograph is at its image path; the plan
//               lists the others as "photo needed" and they stay code-only drafts.
//
// The lifecycle (seeded, publish, rollback) is the one described in
// scripts/seed-car-decoration.mjs's history and docs/car-decoration.md: a product
// is "seeded" when it is in the range's category and its primary photo is the
// seed's own media row (source 'seed', url <dir>/<slug>.webp) created in the same
// statement as the product. Anything else is left alone.
import { statSync } from "node:fs";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { sourceLoader } from "./audit/source-loader.mjs";

export const RANGES = {
  car: { category: "Car Decoration", slug: "car-decoration", dir: "/images/car-decoration/", tmp: "fp_car", script: "scripts/seed-car-decoration.mjs", requirePhotos: true },
  decoration: { category: "Flower Decoration", slug: "flower-decoration", dir: "/images/flower-decoration/", tmp: "fp_dec", script: "scripts/seed-range.mjs decoration", requirePhotos: false },
};

export async function run(rangeKey, argv) {
const range = RANGES[rangeKey];
if (!range) {
  console.error(`Use a range: ${Object.keys(RANGES).join(", ")}.`);
  process.exit(2);
}
const { values: flags, positionals } = parseArgs({
  args: argv,
  allowPositionals: true,
  options: { sql: { type: "boolean", default: false }, "dry-run": { type: "boolean", default: false } },
});
const action = positionals[0] ?? "plan";
if (!["plan", "apply", "publish", "rollback"].includes(action)) {
  console.error("Use plan, apply, publish or rollback.");
  process.exit(2);
}

const CAT = range.slug;
const load = sourceLoader();
const { productCatalog } = load("src/data/productCatalog.ts");
const { PHOTO_DESCRIPTIONS } = load("src/data/productPhotos.ts");
const listed = productCatalog.filter((p) => p.category === range.category);
if (!listed.length) throw new Error(`No ${range.category} products in the catalogue.`);
// A range that may wait for photographs seeds only the products whose photo exists.
const waiting = range.requirePhotos ? [] : listed.filter((p) => !existsSync(`public${p.image}`));
const products = listed.filter((p) => !waiting.includes(p));
if (waiting.length) console.error(`Photo needed, not seeded: ${waiting.map((p) => `${p.slug} (public${p.image})`).join(", ")}`);
if (!products.length) {
  console.error(`No ${range.category} product has its photograph yet; nothing to ${action}.`);
  return;
}

const lit = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const slugify = (v) => v.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const slugs = products.map((p) => lit(p.slug)).join(", ");

// Seeded: see the header. `p` is a products row alias.
const SEEDED = `p.category_id = (select id from categories where slug = '${CAT}') and exists (select 1 from product_images pi join media m on m.id = pi.media_id where pi.product_id = p.id and pi.is_primary and m.source = 'seed' and m.url = '${range.dir}' || p.slug || '.webp' and m.created_at = p.created_at)`;

const REPORT = `select s.slug, coalesce(p.status::text, 'missing') as status, case when p.id is null then '-' when ${SEEDED} then 'seeded' else 'NOT SEEDED (left alone)' end as owner, case when p.id is null then '-' when p.updated_at = p.created_at then 'no' else 'yes' end as admin_edited, (select c.slug from categories c where c.id = p.category_id) as category from unnest(array[${slugs}]) with ordinality s(slug, n) left join products p on p.slug = s.slug order by s.n;`;

async function applySql() {
  const out = [
    `insert into categories (name, slug, sort_order) select ${lit(range.category)}, '${CAT}', (select coalesce(max(sort_order), 0) + 1 from categories) where not exists (select 1 from categories where slug = '${CAT}');`,
  ];
  for (const name of [...new Set(products.flatMap((p) => p.flowerTypes ?? []))]) {
    out.push(`insert into flower_types (name, slug) select ${lit(name)}, ${lit(slugify(name))} where not exists (select 1 from flower_types where name = ${lit(name)} or slug = ${lit(slugify(name))});`);
  }
  for (const p of products) {
    const file = `public${p.image}`;
    const { width, height } = await sharp(file).metadata();
    const alt = PHOTO_DESCRIPTIONS[p.image] ?? p.name;
    const missing = `not exists (select 1 from products where slug = ${lit(p.slug)})`;
    const pid = `(select id from products where slug = ${lit(p.slug)})`;
    out.push(`-- ${p.slug}\ndo $$ begin if ${missing} then`);
    out.push(
      `  with m as (insert into media (filename, url, folder, mime_type, size_bytes, width, height, alt_text, source) values (${lit(p.image.split("/").pop())}, ${lit(p.image)}, 'products', 'image/webp', ${statSync(file).size}, ${width}, ${height}, ${lit(alt)}, 'seed') returning id),\n   pr as (insert into products (slug, name, short_description, description, category_id, status, price_type, requires_whatsapp_confirmation) values (${lit(p.slug)}, ${lit(p.name)}, ${lit(p.description)}, ${lit(p.longDescription)}, (select id from categories where slug = '${CAT}'), 'draft', 'quote', true) returning id)\n  insert into product_images (product_id, media_id, alt_text, sort_order, is_primary) select pr.id, m.id, ${lit(alt)}, 0, true from pr, m;`
    );
    p.whatsIncluded.forEach((v, i) => out.push(`  insert into product_whats_included (product_id, value, sort_order) values (${pid}, ${lit(v)}, ${i});`));
    p.careNotes.forEach((v, i) => out.push(`  insert into product_care_instructions (product_id, value, sort_order) values (${pid}, ${lit(v)}, ${i});`));
    (p.flowerTypes ?? []).forEach((n) => out.push(`  insert into product_flower_types (product_id, flower_type_id) values (${pid}, (select id from flower_types where name = ${lit(n)} or slug = ${lit(slugify(n))} order by (name = ${lit(n)}) desc limit 1));`));
    out.push("end if; end $$;");
  }
  // A DO block is one statement: group each product's lines into it.
  return out.join("\n").split(/\n(?=-- |insert into (?:categories|flower_types))/);
}

const PUBLISH = [
  `update products p set status = 'published', published_at = coalesce(p.published_at, now()) where p.slug in (${slugs}) and p.status = 'draft' and p.updated_at = p.created_at and ${SEEDED};`,
];

const ROLLBACK = [
  `create temp table ${range.tmp}_rb on commit drop as select p.id, p.updated_at = p.created_at as untouched, pi.media_id from products p join product_images pi on pi.product_id = p.id and pi.is_primary where p.slug in (${slugs}) and ${SEEDED};`,
  `create temp table ${range.tmp}_cat on commit drop as select c.id from categories c where c.slug = '${CAT}' and c.created_at = c.updated_at and c.created_at in (select p.created_at from products p where p.id in (select id from ${range.tmp}_rb));`,
  `update products set status = 'draft', updated_at = now() where id in (select id from ${range.tmp}_rb where not untouched) and status <> 'draft';`,
  `delete from products where id in (select id from ${range.tmp}_rb where untouched);`,
  `delete from media m where m.id in (select media_id from ${range.tmp}_rb) and m.source = 'seed' and not exists (select 1 from product_images pi where pi.media_id = m.id);`,
  `delete from categories c where c.id in (select id from ${range.tmp}_cat) and not exists (select 1 from products p where p.category_id = c.id);`,
];

const body = action === "apply" ? await applySql() : action === "publish" ? PUBLISH : action === "rollback" ? ROLLBACK : [];

if (flags.sql) {
  console.log([`-- ${range.category}: ${action} (${range.script})`, "begin;", ...body, REPORT, "commit;"].join("\n"));
  return;
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (or use --sql).");
  process.exit(1);
}
const { Pool } = await import("pg");
const { supabasePoolSsl } = await import("../src/server/db/postgres/ssl.mjs");
const pool = new Pool({ connectionString: url, max: 1, ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(url) ? false : supabasePoolSsl });
const client = await pool.connect();
const commit = action !== "plan" && !flags["dry-run"];
try {
  console.log(`Target ${new URL(url).hostname}: ${action}${commit ? "" : " (rolled back)"}`);
  await client.query("begin");
  for (const sql of body) await client.query(sql);
  const { rows } = await client.query(REPORT);
  console.table(rows);
  await client.query(commit ? "commit" : "rollback");
  console.log(commit ? "Committed." : "Nothing written.");
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(`Failed, nothing written: ${error.message}`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await run(process.argv[2], process.argv.slice(3));
