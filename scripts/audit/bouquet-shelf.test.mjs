// The bouquet shelf's rules (src/utils/bouquetShelf.ts, src/data/bouquetShelf.ts):
// flower membership, OR within a facet and AND between facets, counts of
// distinct designs, the feature choice and its fallback, and the addresses.
// Source-level with the static catalogue; never opens a database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceLoader } from './source-loader.mjs';

const load = sourceLoader();
const shelf = load('src/utils/bouquetShelf.ts');
const opening = load('src/data/bouquetShelf.ts');
const range = load('src/data/catalogueRange.ts');
const { productCatalog } = load('src/data/productCatalog.ts');
const bouquets = range.bouquetRange(productCatalog);
const json = (value) => JSON.parse(JSON.stringify(value));
const item = (flowers, occasions = [], colours = [], budget = null) => ({ flowers, occasions, colours, budget });
const state = (patch = {}) => ({ ...json(shelf.emptyShelfState()), ...patch });

test('flower membership: roses and/or lilies as recorded; "mixed" only when neither', () => {
  for (const product of bouquets) {
    const keys = json(opening.flowerKeys(product));
    assert.equal(keys.includes('roses'), range.recordsFlower(product, 'roses'), product.slug);
    assert.equal(keys.includes('lilies'), range.recordsFlower(product, 'lilies'), product.slug);
    assert.equal(keys.includes('mixed'), !keys.includes('roses') && !keys.includes('lilies'), product.slug);
  }
  assert(bouquets.some((p) => json(opening.flowerKeys(p)).length === 2), 'the catalogue has a design with roses and lilies');
});

test('OR within a facet, AND between facets; a dual design counts once', () => {
  const items = [item(['roses', 'lilies'], ['birthday'], ['red']), item(['roses'], ['anniversary'], ['red']), item(['lilies'], ['birthday'], ['white']), item(['mixed'], ['birthday'], ['yellow'])];
  const shown = (s) => items.filter((i) => shelf.matchesShelf(i, s)).length;
  assert.equal(shown(state({ flower: ['roses'] })), 2);
  assert.equal(shown(state({ flower: ['lilies'] })), 2);
  assert.equal(shown(state({ flower: ['roses', 'lilies'] })), 3);
  assert.equal(shown(state({ flower: ['roses', 'lilies'], occasion: ['birthday'] })), 2);
  assert.equal(shown(state({ occasion: ['birthday'], colour: ['red'] })), 1);
  assert.equal(shown(state({ occasion: ['anniversary'], colour: ['yellow'] })), 0);
  // An option's count applies every other facet, not its own.
  assert.equal(shelf.optionCount(items, state({ flower: ['roses'], occasion: ['birthday'] }), 'flower', 'lilies'), 2);
  assert.equal(shelf.optionCount(items, state({ flower: ['roses'], occasion: ['birthday'] }), 'occasion', 'anniversary'), 1);
});

test('addresses: fragment selection, sort, older anchors and query links; the feature only unfiltered and Featured', () => {
  assert.equal(shelf.shelfUrl('/categories/bouquets/', state({ flower: ['roses', 'lilies'], colour: ['red'] })), '/categories/bouquets#flower=roses%2Clilies&colour=red');
  assert.equal(shelf.shelfUrl('/categories/bouquets?utm_source=x', state({ sort: 'name' })), '/categories/bouquets?utm_source=x#sort=name');
  assert.equal(shelf.shelfUrl('/categories/bouquets', state()), '/categories/bouquets');
  assert.deepEqual(json(shelf.shelfStateFrom({ search: '', hash: '#roses' })).flower, ['roses']);
  assert.deepEqual(json(shelf.shelfStateFrom({ search: '', hash: '#mixed' })).flower, ['mixed']);
  assert.deepEqual(json(shelf.shelfStateFrom({ search: '?occasion=birthday&utm_source=x', hash: '' })).occasion, ['birthday']);
  assert.deepEqual(json(shelf.shelfStateFrom({ search: '', hash: '#flower=roses,tulips&sort=name' })), { ...state(), flower: ['roses'], sort: 'name' });
  assert.equal(shelf.withoutShelfQuery('?occasion=birthday&utm_source=x&flower=roses'), '?utm_source=x');
  assert.equal(shelf.showsFeature(state()), true);
  assert.equal(shelf.showsFeature(state({ sort: 'name' })), false);
  assert.equal(shelf.showsFeature(state({ colour: ['red'] })), false);
});

test('the feature: Red Affair when it qualifies, else the first bouquet with a reviewed photograph; none below five', () => {
  const first = opening.shelfOpening(bouquets);
  assert.equal(first.feature, 'red-affair');
  assert.equal(first.products[0].slug, 'red-affair');
  assert.equal(first.products.length, bouquets.length);
  assert.equal(new Set(Array.from(first.products, (p) => p.slug)).size, bouquets.length, 'each bouquet once');
  const without = opening.shelfOpening(bouquets.filter((p) => p.slug !== 'red-affair'));
  const expected = bouquets.find((p) => p.slug !== 'red-affair' && opening.canFeature(p));
  assert.equal(without.feature, expected.slug);
  const unavailable = opening.shelfOpening(bouquets.map((p) => (p.slug === 'red-affair' ? { ...p, isAvailable: false } : p)));
  assert.notEqual(unavailable.feature, 'red-affair');
  const placeholder = opening.shelfOpening(bouquets.map((p) => (p.slug === 'red-affair' ? { ...p, image: '/images/product-placeholder.svg' } : p)));
  assert.notEqual(placeholder.feature, 'red-affair');
  assert.equal(opening.shelfOpening(bouquets.slice(0, 4)).feature, null);
  // After the feature, the catalogue order is kept.
  assert.deepEqual(Array.from(first.products.slice(1), (p) => p.slug), Array.from(bouquets.filter((p) => p.slug !== 'red-affair'), (p) => p.slug));
});
