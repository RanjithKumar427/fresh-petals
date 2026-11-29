// Fresh Flower Decoration (docs/flower-decoration.md): seven quoted designs in
// three sections on /categories/events, Bengaluru only, drafts until an owned
// photograph exists, packages only while every design is published, and the
// shared enquiry gate with a city restriction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { sourceLoader } from './source-loader.mjs';

const load = sourceLoader();
const { productCatalog } = load('src/data/productCatalog.ts');
const dec = load('src/data/flowerDecoration.ts');
const quote = load('src/shared/quoteOnly.ts');
const seo = load('src/data/seoLanding.ts');
const supply = load('src/data/productSupply.ts');
const nav = load('src/data/collectionNavigation.ts');
const pages = load('src/data/categoryPages.ts');
const designs = productCatalog.filter((p) => p.category === dec.DECORATION_CATEGORY);
const read = (path) => readFileSync(path, 'utf8');

test('decoration: seven designs in three sections, each quoted per unit', () => {
  assert.deepEqual([...designs.map((p) => p.slug)].sort(), [...Object.keys(dec.DECORATION_FACTS)].sort());
  assert.equal(designs.length, 7);
  assert.deepEqual([...dec.DECORATION_SECTIONS.map((s) => s.id)], ['door-flower-decoration', 'pooja-backdrop-flowers', 'table-reception-flowers']);
  for (const p of designs) {
    const facts = dec.DECORATION_FACTS[p.slug];
    assert(quote.isQuoteOnly(p) && p.priceType === 'quote', `${p.slug}: quote-only`);
    assert.equal(quote.publicPriceView(p).priceLabel, quote.QUOTE_ONLY_PRICE_LABEL);
    assert.equal(supply.productKind(p), 'installation');
    assert(/^Quoted per /.test(facts.unit), `${p.slug}: unit line`);
    assert(p.collectionTags.includes(dec.DECORATION_HUB_SLUG), `${p.slug}: listed on the hub`);
    assert(p.image.startsWith(`${dec.DECORATION_IMAGE_DIR}/`), p.slug);
    assert(!/\b(arch|wall d[eé]cor)\b/i.test([p.name, p.description].join(' ')), `${p.slug}: arches and wall décor are out of scope`);
  }
  const table = dec.DECORATION_FACTS['low-table-flower-centrepiece'];
  assert.deepEqual([...table.options], ['Pink Rose', 'Coral Gerbera & Rose']);
  assert(table.covers.some((line) => /vessel/i.test(line)), 'centrepiece states the vessel');
  assert(dec.DECORATION_FACTS['marigold-white-pooja-frame-flowers'].covers.some((line) => /no frame is supplied/.test(line)), 'pooja quote says what it covers');
  assert(dec.DECORATION_FACTS['reception-desk-flower-pair'].covers.some((line) => /Floor-standing flowers .* quoted separately/.test(line)));
});

test('decoration: no unconfirmed service commitment in the copy', () => {
  for (const p of designs) {
    const facts = dec.DECORATION_FACTS[p.slug];
    const copy = [p.description, p.longDescription, ...p.whatsIncluded, ...facts.covers].join(' ');
    assert(!/((?<!whether )removal (is )?included|free removal|no drilling|nails?|2-hour delivery available|same[- ]day)/i.test(copy), `${p.slug}: ${copy}`);
    assert(facts.confirm.some((line) => /removal|kept|collected|set-up time/i.test(line)), `${p.slug}: open points confirmed with the quote`);
  }
  assert(/not 2-hour delivery/.test(dec.decorationDraft(designs[0], 'https://x/')));
});

test('decoration: WhatsApp drafts ask for what each job needs', () => {
  const draft = (slug) => dec.decorationDraft(designs.find((p) => p.slug === slug), `https://www.onlyfreshpetals.in/products/${slug}`);
  for (const p of designs) {
    const text = draft(p.slug);
    assert(text.includes(p.name), `${p.slug}: names the design`);
    assert(/Event date: /.test(text) && /Locality or pincode in Bengaluru: /.test(text), `${p.slug}: date and locality`);
    assert(/fitting, any rental and removal/.test(text) || /Please confirm in the quote: .*fitt.*rental.*removal/.test(text), `${p.slug}: fitting, rental, removal`);
    assert(!/Recipient city/i.test(text), 'the city line is added by the shared gate');
  }
  for (const slug of ['fresh-flower-door-corner', 'marigold-white-pooja-frame-flowers']) {
    const text = draft(slug);
    assert(/Approximate width/.test(text) && /Set-up time: /.test(text) && /attach a photo/.test(text), slug);
    assert(!/Number of tables/.test(text), slug);
  }
  assert(/Number of tables: /.test(draft('low-table-flower-centrepiece')) && /Option: Pink Rose \/ Coral Gerbera & Rose/.test(draft('low-table-flower-centrepiece')));
  assert(/Number of counters: /.test(draft('reception-desk-flower-pair')));
  for (const slug of ['l-shaped-door-flower-decoration', 'full-floral-entrance-frame', 'traditional-flower-swag-entrance']) {
    const text = draft(slug);
    assert.equal(dec.DECORATION_FACTS[slug].section, 'door-flower-decoration', slug);
    assert(/Opening width and height: /.test(text) && /Set-up time: /.test(text) && /attach a photo of the venue/.test(text), `${slug}: dimensions, set-up time, venue photo`);
    assert(/^Colours: .+ \/ .+/m.test(text), `${slug}: colours are options`);
    assert(/Please confirm in the quote: .*fitt.*rental.*removal/.test(text), `${slug}: states what the quote confirms`);
  }
  assert(/Drop on the left or the right: /.test(draft('l-shaped-door-flower-decoration')));
  assert(/whether a frame is supplied and whether it is a rental/.test(draft('full-floral-entrance-frame')) && /coverage \(top and both sides\)/.test(draft('full-floral-entrance-frame')));
  assert(/Side drops wanted/.test(draft('traditional-flower-swag-entrance')));
  const [house, office] = dec.DECORATION_PACKAGES;
  const names = Object.fromEntries(designs.map((p) => [p.slug, p.name]));
  assert.equal(house.name, 'Door + Pooja Flowers');
  assert.equal(office.name, 'Office Opening Flowers');
  const pack = dec.packageDraft(office, names, 'https://x/categories/events#office-opening-flowers');
  assert(pack.includes('Office Opening Flowers') && /Number of counters/.test(pack) && /Which entrance or doorway/.test(pack) && /Approximate width/.test(pack));
});

test('decoration: packages need every design published, and add no product records', () => {
  assert.equal(dec.availablePackages(new Set()).length, 0);
  assert.equal(dec.availablePackages(new Set(['fresh-flower-door-corner'])).length, 0);
  assert.deepEqual([...dec.availablePackages(new Set(['fresh-flower-door-corner', 'reception-desk-flower-pair'])).map((p) => p.id)], ['office-opening-flowers']);
  for (const pack of dec.DECORATION_PACKAGES) assert(!productCatalog.some((p) => p.slug === pack.id), `${pack.id}: no product record`);
});

test('decoration: hub, canonical and discovery', () => {
  assert.equal(dec.DECORATION_HUB_PATH, '/categories/events');
  assert.equal(dec.DECORATION_LANDING.title, 'Fresh Flower Decoration in Bengaluru | Fresh Petals');
  assert(dec.DECORATION_LANDING.title.length <= 70);
  assert.equal(seo.CANONICAL_CATEGORY['flower-decoration'], 'events');
  assert(!seo.CATEGORY_LANDING.events, 'the events landing is conditional (DECORATION_LANDING)');
  // Published-only: no published design, no hub label in the directory.
  const without = productCatalog.filter((p) => p.category !== dec.DECORATION_CATEGORY);
  const label = (catalogue) => nav.collectionGroups(catalogue).flatMap((g) => g.links).find((l) => l.href === '/categories/events')?.label;
  assert.notEqual(label(without), 'Fresh flower decoration (Bengaluru)');
  assert.equal(label(productCatalog), 'Fresh flower decoration (Bengaluru)');
  assert.equal(pages.categoryProducts('events', productCatalog).primary.filter((p) => p.category === dec.DECORATION_CATEGORY).length, 7);
  // Existing event records keep their slugs.
  for (const slug of ['premium-flower-basket', 'table-decor-addon', 'fresh-flower-toran']) assert(productCatalog.some((p) => p.slug === slug), slug);
  const corporate = read('src/pages/categories/corporate-floral-gifting.astro');
  assert(corporate.includes('Flowers for office openings and events'));
  assert(/publishedDecorations\(catalogue/.test(corporate), 'corporate links published designs only');
  assert(/publishedDecorations\(publicCatalogue/.test(read('src/pages/occasions/[slug].astro')), 'occasions link published designs only');
  assert(/designs\.length\s*\n?\s*\?/.test(read('src/pages/categories/[slug].astro')), 'hub only with a published design');
});

test('decoration: enquiries use the shared gate, Bengaluru only, no basket', () => {
  const gate = read('src/utils/productEnquiry.ts');
  assert(/data-enquiry-cities|enquiryCities/.test(gate) && /cityAllowed\(link, city\)/.test(gate));
  assert(/if \(!cityAllowed\(link, city\)\) \{\s*event\.preventDefault\(\);\s*event\.stopImmediatePropagation\(\);/.test(gate), 'blocked before analytics');
  assert.deepEqual([...dec.DECORATION_CITIES], ['bengaluru']);
  const enquiry = read('src/components/decoration/DecorationEnquiry.astro');
  for (const attr of ['data-product-enquiry', 'data-enquiry-text={draft}', 'data-enquiry-cities=', 'data-enquiry-city-message=', 'Request a quote']) assert(enquiry.includes(attr), attr);
  const card = read('src/components/ProductCard.astro');
  assert(/\{!decoration && <button/.test(card), 'no basket button on decoration cards');
  assert(/data-enquiry-cities=\{decoration/.test(card));
  const product = read('src/pages/products/[slug].astro');
  assert(/decoration\s*\n?\s*\? <DecorationEnquiry/.test(product), 'decoration product pages skip ProductOptions');
  const hub = read('src/components/decoration/DecorationHub.astro');
  assert(/Not part of 2-hour delivery/.test(hub));
  assert(read('src/server/services/CityCatalogue.ts').includes('DECORATION_CITIES'), 'other cities leave the designs out');
});

test('decoration: each design has a labelled reference image saying what we quote', () => {
  const photos = load('src/data/productPhotos.ts');
  for (const p of designs) {
    assert(existsSync(`public${p.image}`), `${p.slug}: image file`);
    assert.equal(photos.photoStatus(p), 'illustrative', `${p.slug}: reviewed as illustrative, never in the image sitemap`);
    const ref = photos.referenceImage(p.image);
    assert(ref && /^We quote|^Shown for|^The photo shows a larger set-up\. We quote/.test(ref.quoting), `${p.slug}: reference label and what we quote`);
    assert(photos.productPhotoAlt(p).includes('not our work'), p.slug);
  }
  assert.equal(photos.referenceImage('/images/flower-decoration/marigold-white-pooja-frame-flowers.webp').label, 'Flower-style reference');
  assert(/one shallow swag and two short drops/.test(photos.referenceImage('/images/flower-decoration/marigold-white-pooja-frame-flowers.webp').quoting));
  const images = designs.map((p) => p.image);
  assert.equal(new Set(images).size, images.length, 'a distinct image per design');
  for (const slug of ['fresh-flower-door-corner', 'l-shaped-door-flower-decoration', 'full-floral-entrance-frame', 'traditional-flower-swag-entrance', 'low-table-flower-centrepiece', 'reception-desk-flower-pair']) assert.equal(photos.referenceImage(`/images/flower-decoration/${slug}.webp`).label, 'Reference image');
});

test('decoration: drafts until a photograph exists; the seed waits for it', () => {
  const missing = designs.filter((p) => !existsSync(`public${p.image}`));
  const out = execFileSync(process.execPath, ['scripts/seed-range.mjs', 'decoration', 'apply', '--sql'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  for (const p of missing) assert(!out.includes(`'${p.slug}'`), `${p.slug}: no photo, must not be seeded`);
  for (const p of designs.filter((p) => !missing.includes(p))) assert(out.includes(`'${p.slug}'`), `${p.slug}: photo present, seeded`);
  assert(/category "Flower Decoration"|Flower Decoration/.test(read('docs/flower-decoration.md')));
});
