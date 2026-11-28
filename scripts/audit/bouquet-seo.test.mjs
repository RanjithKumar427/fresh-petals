// Bouquet SEO gap analysis (29 Nov 2026): flower collections list only the
// fresh-flower range, bouquet titles say what each design is, the image
// manifest names real files at their real widths, Bengaluru buyers can open
// the full bouquet range, and the quick enquiry carries a short quote brief.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { sourceLoader } from './source-loader.mjs';

const load = sourceLoader();
const { productCatalog } = load('src/data/productCatalog.ts');
const range = load('src/data/catalogueRange.ts');
const pages = load('src/data/categoryPages.ts');
const titles = load('src/data/productTitles.ts');
const brief = load('src/utils/quoteBrief.ts');
const city = load('src/utils/cityEnquiry.ts');
const read = (file) => readFileSync(file, 'utf8');

test('rose and lily collections: fresh flowers only, loose stems kept, vehicle designs stay under Car Decoration', () => {
  for (const [slug, flower] of [['rose', 'roses'], ['lilies', 'lilies']]) {
    const { primary } = pages.categoryProducts(slug, productCatalog);
    assert(primary.length > 0, slug);
    for (const product of primary) {
      assert(range.isAllFlowersProduct(product), `${slug}: ${product.slug} (${product.category}) is not in the fresh-flower range`);
      assert(range.recordsFlower(product, flower) || range.stemsOf([product], flower).length === 1, `${slug}: ${product.slug} records no ${flower}`);
    }
    assert.equal(primary.filter((product) => product.category === 'By Stems').length, 1, `${slug}: its loose-stem listing`);
    assert.equal(primary.filter((product) => product.category === 'Car Decoration').length, 0, `${slug}: vehicle designs`);
  }
  const car = productCatalog.filter((product) => product.category === 'Car Decoration');
  assert.deepEqual(pages.categoryProducts('car-decoration', productCatalog).primary.map((p) => p.slug).sort(), car.map((p) => p.slug).sort());
  // The static catalogue at 2f4397c..19e2b9d: 28 → 14 rose results, 17 → 16 lily results.
  assert.equal(pages.categoryProducts('rose', productCatalog).primary.length, 14);
  assert.equal(pages.categoryProducts('lilies', productCatalog).primary.length, 16);
});

test('bouquet titles: the creative name first, the recorded flowers after it, branded, at most 70 characters', () => {
  const byslug = Object.fromEntries(productCatalog.map((p) => [p.slug, p]));
  assert.equal(titles.productTitle(byslug['blue-mountain-grace']), 'Blue Mountain Grace – Rose & Gypsophila Bouquet | Fresh Petals');
  assert.equal(titles.productTitle(byslug['sunshine-story']), 'Sunshine Story Sunflower & White Rose Bouquet | Fresh Petals');
  assert.equal(titles.productTitle(byslug['red-affair']), 'Red Affair – Red Rose Bouquet | Fresh Petals');
  for (const product of range.bouquetRange(productCatalog)) {
    const title = titles.productTitle(product);
    assert(title.startsWith(product.name), title);
    assert(title.endsWith(' | Fresh Petals') && title.length <= 70, `${title} (${title.length})`);
  }
  // The heading carries the identity under the name.
  assert.match(read('src/pages/products/[slug].astro'), /<h1[^>]*>\s*\{product\.name\}[\s\S]*?data-product-identity[\s\S]*?<\/h1>/);
});

test('image manifest: every entry names an existing file, descriptors never exceed the original', () => {
  const variants = JSON.parse(read('src/data/imageVariants.json'));
  const dimensions = JSON.parse(read('src/data/imageDimensions.json'));
  for (const [image, entry] of Object.entries(variants)) {
    assert(existsSync(`public${image}`), `missing original ${image}`);
    const width = dimensions[image]?.width;
    for (const [descriptor, file] of Object.entries(entry)) {
      assert(existsSync(`public${file}`), `missing derivative ${file}`);
      if (width) assert(Number(descriptor) <= width, `${file}: ${descriptor}w is wider than the ${width}px original`);
    }
  }
  for (const image of Object.keys(dimensions)) assert(existsSync(`public${image}`), `dimensions for a missing file: ${image}`);
});

test('Bengaluru: the full bouquet collection uses the national rule and is linked from the hub', () => {
  const service = read('src/server/services/CityCatalogue.ts');
  assert.match(service, /id: "all-bouquets"[\s\S]*?bouquetRange\(publicCatalogue\)/);
  assert.match(read('src/pages/categories/bouquets.astro'), /bouquetRange\(publicCatalogue\)/);
  const hubs = load('src/data/cityHubs.ts');
  const bengaluru = hubs.CITY_HUBS.find((hub) => hub.slug === 'bengaluru');
  assert(bengaluru.sections.find((section) => section.id === 'bouquets').collections.includes('all-bouquets'));
  assert.match(read('src/pages/locations/[city].astro'), /Browse all \{collection\.count\} bouquets for \{city\.name\}/);
  // The shop stays a noindex shopping view.
  assert.match(read('src/pages/locations/[city]/shop.astro'), /noindex=\{true\}/);
});

test('quick quote brief: date and locality or pincode, labelled blanks when not given, no contact details', () => {
  assert.deepEqual([...brief.quoteBriefLines()], ['Preferred delivery date: ', 'Locality or pincode: ']);
  assert.deepEqual([...brief.quoteBriefLines({ date: '2026-12-05', area: '  Indiranagar \n 560038 ' })], ['Preferred delivery date: Sat 5 Dec 2026', 'Locality or pincode: Indiranagar 560038']);
  assert.equal(brief.briefDate('2026-02-30'), '');
  assert.equal(brief.briefArea('x'.repeat(80)).length, 60);
  assert(brief.hasQuoteBrief('Bouquets') && brief.hasQuoteBrief('Lilies'));
  for (const category of ['Car Decoration', 'Garlands', 'By Stems', 'Pooja Flowers']) assert(!brief.hasQuoteBrief(category), category);
  const draft = city.productEnquiryDraft({ name: 'Red Affair', url: 'https://onlyfreshpetals.in/products/red-affair', quoteOnly: true, priceLabel: '', brief: true });
  assert.match(draft, /Preferred delivery date: \nLocality or pincode: /);
  assert.doesNotMatch(draft, /phone|recipient's name|full address/i);
  assert.match(city.productEnquiryDraft({ name: 'Rose stems', url: 'u', quoteOnly: true, priceLabel: '' }), /\nDate: \n/);
  // Analytics for the quick enquiry sends the product, never the brief.
  const options = read('src/components/ProductOptions.astro');
  const tracker = options.match(/function trackWhatsappEnquiry[\s\S]*?\n  \}/)[0];
  assert.doesNotMatch(tracker, /quick|date|area|pincode/i);
  // The brief is read only for bouquets and lilies, after the city gate passes.
  assert.match(options, /const quoteBrief = hasQuoteBrief\(product\.category\)/);
  const handler = options.slice(options.indexOf('simpleWhatsappButton?.addEventListener'));
  assert(handler.indexOf('requireRecipientCity') < handler.indexOf('quickBriefLines()'));
  assert(handler.indexOf('if (!city)') < handler.indexOf('trackWhatsappEnquiry(meta)'));
  // Its own attribute names: the detailed panel's Today/Tomorrow buttons use data-quick-date.
  assert.doesNotMatch(options.match(/data-quick-quote[\s\S]*?<\/div>/)[0], /data-quick-date|data-quick-area/);
  assert.match(options, /data-quote-brief-date/);
});

test('product page main image: the original is listed at its measured width', () => {
  const page = read('src/pages/products/[slug].astro');
  assert.doesNotMatch(page, /\$\{product\.image\} 1200w/);
  assert.match(page, /`\$\{product\.image\} \$\{mainDimensions\.width\}w`/);
});
