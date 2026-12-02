// Audit fixture only: makes a few garland designs public in the throwaway
// fixture database (scripts/audit/local-fixture.mjs), so a local or preview
// build shows the homepage garland grid and garland pages. Each gets a
// generated, plainly labelled stand-in photo ("Fixture garland photo") under
// <root>/public/images/fixture-garlands/, never committed. Refuses any
// database other than the local fixture.
//   node scripts/audit/fixture-garlands.mjs <public-dir> [<public-dir> ...]
import pg from 'pg';
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';

const url = process.env.DATABASE_URL ?? '';
if (!/@127\.0\.0\.1:55437\/freshpetals_audit/.test(url)) throw new Error('fixture-garlands: DATABASE_URL must be the local audit fixture (127.0.0.1:55437/freshpetals_audit).');
const roots = process.argv.slice(2);
if (!roots.length) throw new Error('Usage: node scripts/audit/fixture-garlands.mjs <public-dir> [...]');
const drafts = JSON.parse(readFileSync('src/data/garlandDrafts.json', 'utf8')).designs;
const CODES = ['FP-G001', 'FP-G034', 'FP-G106', 'FP-G035', 'FP-G086', 'FP-G085'];
const extra = drafts.find((d) => d.filters?.[0] === 'designer-mixed');
const picked = [...drafts.filter((d) => CODES.includes(d.code)), ...(extra ? [extra] : [])];
const TINT = { rose: '#b23a48', lotus: '#d98ca3', tuberose: '#e9e2cf', 'designer-mixed': '#8a5a9e' };

const pool = new pg.Pool({ connectionString: url });
try {
  for (const design of picked) {
    const file = `${design.slug}.webp`;
    const tint = TINT[design.filters?.[0]] ?? '#a0a0a0';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="100%" height="100%" fill="#26362f"/><ellipse cx="400" cy="560" rx="230" ry="330" fill="none" stroke="${tint}" stroke-width="70"/><text x="50%" y="12%" font-family="sans-serif" font-size="40" text-anchor="middle" fill="#f1d9a8">${design.code}</text><text x="50%" y="92%" font-family="sans-serif" font-size="30" text-anchor="middle" fill="#faf7f2">Fixture garland photo</text></svg>`;
    for (const root of roots) {
      mkdirSync(`${root}/images/fixture-garlands`, { recursive: true });
      await sharp(Buffer.from(svg)).webp({ quality: 70 }).toFile(`${root}/images/fixture-garlands/${file}`);
    }
    const product = (await pool.query("UPDATE products SET status='published' WHERE slug=$1 RETURNING id", [design.slug])).rows[0];
    if (!product) continue;
    await pool.query("UPDATE garland_details SET photo_permission='granted', sample_verified=true WHERE product_id=$1", [product.id]);
    // The design's recorded flower filters (src/data/garlandDrafts.json), so the
    // flower collections (/categories/garlands/rose …) are built for the fixture.
    for (const filter of design.filters ?? []) await pool.query('INSERT INTO product_garland_filters (product_id, filter) VALUES ($1, $2) ON CONFLICT DO NOTHING', [product.id, filter]);
    const exists = await pool.query('SELECT 1 FROM product_images WHERE product_id=$1', [product.id]);
    if (exists.rowCount) continue;
    const media = (await pool.query("INSERT INTO media (filename,bucket,path,url,folder,mime_type,width,height,alt_text,source) VALUES ($1,'media',$2,$3,'products','image/webp',800,1000,$4,'seed') RETURNING id",
      [file, `fixture-garlands/${file}`, `/images/fixture-garlands/${file}`, `${design.title} (fixture photo)`])).rows[0].id;
    await pool.query('INSERT INTO product_images (product_id,media_id,is_primary,sort_order) VALUES ($1,$2,true,0)', [product.id, media]);
  }
  console.log(`fixture garlands public: ${picked.map((d) => d.code).join(', ')}`);
} finally {
  await pool.end();
}
