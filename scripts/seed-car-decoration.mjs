#!/usr/bin/env node
// Database records for the Car Decoration range (src/data/productCatalog.ts,
// category "Car Decoration"), so each product can be listed by the storefront
// and edited in the admin. docs/car-decoration.md has the release order.
//
//   node scripts/seed-car-decoration.mjs [plan]       # report only (default)
//   node scripts/seed-car-decoration.mjs apply        # add missing products, as DRAFTS
//   node scripts/seed-car-decoration.mjs publish      # publish seeded drafts nobody has touched
//   node scripts/seed-car-decoration.mjs rollback     # withdraw the seed (see below)
//   add --sql to print the statements instead (e.g. for the Supabase SQL editor);
//   add --dry-run to run apply/publish/rollback and roll back.
//
// What the seed owns. A product counts as seeded only when it is in the
// car-decoration category and its primary photo is the seed's own media row
// (source 'seed', url /images/car-decoration/<slug>.webp) created in the same
// transaction as the product. Anything else — a product that already had the
// slug, or one whose photo the admin replaced — is never published or removed
// by this script, only reported.
//
//   apply     category (if missing), flower types (if missing), and for each slug
//             not in the database: media row, product (draft, quote, WhatsApp
//             confirmation), photo, included items, care notes, flower types.
//             Existing slugs are skipped. No occasion is assigned.
//   publish   seeded drafts with updated_at = created_at (no admin save since
//             the seed) become published; updated_at is left as it is, so a later
//             admin edit stays detectable. Drafts an admin has edited are left.
//   rollback  seeded products never edited by an admin are deleted (with their
//             details and seed media); seeded products an admin has edited are
//             only moved to draft, keeping the edits; the category is removed
//             only if it is then empty and was created with the seed.
// Every action is one transaction and can be repeated safely.
// Implemented by scripts/seed-range.mjs (range "car"); this entry point and its
// output are unchanged.
import { run } from "./seed-range.mjs";

await run("car", process.argv.slice(2));
