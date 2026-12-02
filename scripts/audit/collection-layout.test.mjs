// Collection pages (audit 18 Nov 2026): the shared header, the filter rows,
// the bouquet list's browsing path, card alignment and empty ranges.
// Source-level; never opens a database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceLoader } from './source-loader.mjs';

const read = (path) => readFileSync(path, 'utf8');

test('F1: collection headers start the title and introduction together', () => {
  for (const path of ['src/components/category/CategoryPage.astro', 'src/pages/categories/garlands.astro', 'src/pages/categories/garlands/[flower].astro']) {
    const head = read(path).match(/\.collection-head \{[\s\S]*?\n {2}\}\n\s*@media[\s\S]*?\n {2}\}/)[0];
    assert(/align-items: start/.test(head) && !/align-items: end/.test(head), path);
  }
});

test('F2: the bouquet list is one shelf; the named-design lists by flower come after the cards', () => {
  const page = read('src/components/category/CategoryPage.astro');
  const shelf = page.indexOf('<BouquetShelf');
  const guide = page.indexOf('data-group-guidance-all');
  assert(shelf > 0 && guide > shelf, 'the guide follows the shelf');
  // The former group anchors land on the guide without scripts; the shelf reads them as a flower with scripts.
  assert(/<div id=\{group\.id\}[^>]*data-group-guidance=\{group\.id\}/.test(page) && /bouquetLine\(product\)/.test(page.slice(guide)));
  assert(!/data-group-link|data-group-overlap|data-shop-group/.test(page), 'no grouped grids, group jump row or overlap copy');
  const script = read('src/components/category/BouquetShelf.astro');
  assert(/flowerAnchor\(location\.hash\)/.test(script) && /flowerAnchor\(url\.hash\)/.test(script));
});

test('F3–F4: one row per filter group; group links count the visible placements', () => {
  const filters = read('src/components/occasion/ShopFilters.astro');
  const row = filters.match(/\.filters__row \{[^}]*\}/)[0];
  assert(/display: grid/.test(row) && !/overflow-x/.test(row), 'groups stack instead of sharing one sideways row');
  assert(/flex-wrap: wrap/.test(filters));
  assert(/\[data-group-link\]/.test(filters) && /link\.hidden = n === 0/.test(filters));
});

test('F6: card actions sit at the bottom of the card; long names and codes wrap', () => {
  const card = read('src/components/ProductCard.astro');
  assert(/fp-card flex h-full flex-col/.test(card) && /flex flex-1 flex-col/.test(card) && /mt-auto pt-4/.test(card));
  assert((card.match(/\[overflow-wrap:anywhere\]/g) ?? []).length >= 2);
});

test('F7: every empty range says whether it is sold; enquiries only where the introduction supports one', () => {
  const { EMPTY_RANGES, CATEGORY_INTROS, emptyRangeCopy } = sourceLoader()('src/data/categoryPages.ts');
  for (const [slug, range] of Object.entries(EMPTY_RANGES)) {
    const intro = CATEGORY_INTROS[slug];
    assert(intro, slug);
    if (range.kind === 'not-offered') assert(/not sold/i.test(intro), `${slug}: intro says it is not sold`);
    else assert(/WhatsApp/.test(intro), `${slug}: intro invites a WhatsApp message`);
    // A quotation is offered only where the introduction itself asks for one.
    if (range.kind === 'quote') assert(/quotation/i.test(intro), `${slug}: intro asks for a quotation`);
    assert(range.see.href.startsWith('/categories/'));
  }
  // Unconfirmed offers check availability, never "custom order" (owner to confirm).
  for (const slug of ['flowers-and-jewellery', 'pooja-urli-boxes', 'eid-al-adha', 'mini-bouquets', 'tuberose-rajnigandha', 'hydrangeas', 'orchid']) assert.equal(EMPTY_RANGES[slug].kind, 'check', slug);
  assert.equal(EMPTY_RANGES['bulk-orders'].kind, 'quote');
  assert.equal(Object.values(EMPTY_RANGES).filter((r) => r.kind === 'not-offered').length, 6);
  // Heading, panel, button and draft say the same thing.
  const check = emptyRangeCopy('check', 'Flowers & Jewellery');
  assert(/Check availability/.test(check.heading) && check.cta === 'Check availability' && /check availability for Flowers & Jewellery/.test(check.draft));
  assert(!/custom|made to order/i.test(check.heading + check.body + check.cta + check.draft));
  const quote = emptyRangeCopy('quote', 'Bulk Flowers');
  assert(/quotation/i.test(quote.cta + quote.draft + quote.body));
  const none = emptyRangeCopy('not-offered', 'Tea');
  assert.equal(none.cta, null); assert.equal(none.draft, null);
  assert.equal(emptyRangeCopy(undefined, 'X').cta, null);
  // Every range whose introduction says it is not listed or not sold is classified
  // (stationery is the exception: it lists greeting cards).
  for (const [slug, intro] of Object.entries(CATEGORY_INTROS)) {
    if (/not (listed|sold)|No .* listed/.test(intro) && slug !== 'stationery') assert(EMPTY_RANGES[slug], `${slug} is classified`);
  }
  const page = read('src/components/category/CategoryPage.astro');
  assert(/emptyCopy\.cta && emptyCopy\.draft/.test(page) && /whatsappLink\(emptyCopy\.draft\)/.test(page));
});

test('F4: the bouquet shelf: feature span only in the unfiltered Featured view; one DOM order; no city selector on cards', () => {
  const shelf = read('src/components/category/BouquetShelf.astro');
  // Catalogue order is captured before the feature is promoted; promotion and span go together.
  assert(/data-order=\{catalogue\.indexOf\(product\)\}/.test(shelf) && /const promote = hasFeature && showsFeature\(state\)/.test(shelf) && /grid\.toggleAttribute\("data-featured", promote\)/.test(shelf));
  assert(/promote \? byFeatured : byCatalogue/.test(shelf));
  assert(/grid-column: 1 \/ span 2;\s*grid-row: 1 \/ span 2;/.test(shelf) && /repeat\(4, minmax\(0, 1fr\)\)/.test(shelf) && /repeat\(3, minmax\(0, 1fr\)\)/.test(shelf) && /repeat\(2, minmax\(0, 1fr\)\)/.test(shelf));
  assert(/grid\.append\(\.\.\.ordered\)/.test(shelf), 'sorting reorders the DOM, so keyboard order follows the visible order');
  const card = read('src/components/ProductCard.astro');
  const shelfCard = card.slice(card.indexOf('{variant === "shelf" && ('), card.indexOf('{variant !== "shelf" && ('));
  assert(!/data-destination-control|DestinationCity/.test(shelfCard), 'no city selector on a card');
  assert(/data-product-enquiry\s*data-enquiry-text=\{finalMessage\}/.test(shelfCard) && /href=\{enquiryFallbackHref\}/.test(shelfCard), 'the same gated enquiry as the grid card');
  // Visual and keyboard order: price, the outlined basket action, then the one solid enquiry.
  assert(shelfCard.indexOf('shelf-card__price') < shelfCard.indexOf('shelf-card__basket') && shelfCard.indexOf('shelf-card__basket') < shelfCard.indexOf('shelf-card__enquire') && !/View bouquet|priceBadge/.test(shelfCard));
  // The large card's photograph stays square: no expanding photo row or split facts/actions.
  // The shared presentation lives in one stylesheet (src/styles/shelf.css), used by every opted-in listing.
  const css = read('src/styles/shelf.css');
  assert(!/aspect-ratio: auto/.test(css) && !/shelf-card--feature \{\s*display: grid/.test(css) && /\.shelf-card__photo \{[^}]*aspect-ratio: 1;/.test(css));
  assert(!/group-hover:scale|shelf-card:hover \.shelf-card__img/.test(shelfCard + css), 'no hover zoom on the shelf');
  assert(/@import "\.\/shelf\.css";/.test(read('src/styles/global.css')));
  // Opted-in listings: the category pages, garlands (main and flower routes) and the corporate examples.
  assert(/variant="shelf"/.test(read('src/components/category/CategoryPage.astro')) && /fp-shelf-grid/.test(read('src/components/GarlandListing.astro')) && /fp-shelf-grid/.test(read('src/pages/categories/garlands/[flower].astro')) && /shelf-card/.test(read('src/components/GarlandCard.astro')) && /fp-shelf-grid/.test(read('src/pages/categories/corporate-floral-gifting.astro')));
  assert(/html:has\(main\[data-catalogue\]\) \.site-header/.test(css), 'opaque pinned header on catalogue pages');
});

test('filter links carry the served address: no trailing slash from a prerendered path', () => {
  const { shopFilterUrl } = sourceLoader()('src/utils/shopFilters.ts');
  const none = { occasion: [], budget: [], colour: [], intent: null };
  assert.equal(shopFilterUrl('/categories/bouquets/', { ...none, colour: ['red'] }), '/categories/bouquets#colour=red');
  assert.equal(shopFilterUrl('/occasions/birthday/', none), '/occasions/birthday');
  assert.equal(shopFilterUrl('/categories/bouquets/?utm_source=x', none), '/categories/bouquets?utm_source=x');
  assert.equal(shopFilterUrl('/', none), '/');
});
