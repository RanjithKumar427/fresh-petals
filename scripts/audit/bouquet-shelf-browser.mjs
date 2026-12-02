// Browser checks for the bouquet shelf (/categories/bouquets), for a local
// build, the preview Worker or production:
//   node scripts/audit/bouquet-shelf-browser.mjs http://127.0.0.1:4330 [--shots=dir]
// Read-only and isolated: every WhatsApp, Google Analytics and enquiry-log
// request is intercepted and answered locally, so nothing is sent; each
// scenario uses a fresh browser context (no saved city, basket or saves).
// Counts are read from the page and its ItemList, never hard-coded.
// Needs playwright-core and Google Chrome.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) throw new Error('Usage: node scripts/audit/bouquet-shelf-browser.mjs https://host [--shots=dir]');
const shots = process.argv.find((arg) => arg.startsWith('--shots='))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });
const PAGE = `${base}/categories/bouquets`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).slice(0, 400)}` : ''}`);
};

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome' });
async function context({ width = 1440, height = 900, js = true, scale = 1 } = {}) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone, javaScriptEnabled: js });
  const log = { drafts: [], writes: 0 };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(new URL(route.request().url()).searchParams.get('text') ?? ''); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => route.fulfill({ status: 204, body: '' }));
  await ctx.route((url) => url.pathname === '/api/inquiries', (route) => { log.writes++; return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  // WhatsApp opens in a new tab: its address is recorded by the route above, the tab is closed.
  ctx.on('page', (page) => page.waitForLoadState('domcontentloaded').then(() => (page.url().includes('wa.me') ? page.close() : null)).catch(() => {}));
  return { ctx, log };
}
const shelf = (page) => page.evaluate(() => {
  const items = [...document.querySelectorAll('[data-shop-item]')];
  const shown = items.filter((item) => !item.hidden);
  return {
    hash: location.hash, search: location.search,
    total: items.length, slugs: items.map((item) => item.dataset.slug), shown: shown.map((item) => item.dataset.slug),
    count: document.querySelector('[data-shop-count]')?.textContent.trim(),
    featured: document.querySelector('[data-shelf-grid]').hasAttribute('data-featured'),
    pressed: [...document.querySelectorAll('[data-filter-value][aria-pressed="true"]')].map((chip) => `${chip.dataset.filterGroup}:${chip.dataset.filterValue}`).sort().join(','),
    empty: !document.querySelector('[data-shop-empty]').hidden,
    sort: document.querySelector('[data-shelf-sort]')?.value,
  };
});
const openPanel = async (page) => { if ((await page.locator('[data-shelf-toggle]').getAttribute('aria-expanded')) !== 'true') await page.locator('[data-shelf-toggle]').click(); };
const chip = (page, group, value) => page.locator(`[data-filter-group="${group}"][data-filter-value="${value}"]`);

try {
  // 1. Desktop opening: the feature spans two columns and two rows beside four cards; the sixth starts a row.
  {
    const { ctx } = await context({ width: 1440, height: 900, scale: 2 });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    const layout = await page.evaluate(() => {
      const items = [...document.querySelectorAll('[data-shop-item]')].slice(0, 10).map((item) => { const r = item.getBoundingClientRect(); return { slug: item.dataset.slug, feature: item.hasAttribute('data-feature'), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
      const img = document.querySelector('[data-feature] img');
      const chosen = img.srcset.split(',').map((part) => part.trim().split(/\s+/)).find(([url]) => new URL(url, location.href).href === img.currentSrc);
      return { items, natural: chosen ? parseInt(chosen[1], 10) : img.naturalWidth, rendered: Math.round(img.getBoundingClientRect().width), src: img.currentSrc.split('/').pop(), sizes: img.sizes };
    });
    const [f, a, b, c, d, e] = layout.items;
    const col = a.w;
    const ok = f.feature && Math.abs(f.w - (2 * col + (b.x - a.x - col))) <= 2 && a.y === f.y && b.y === f.y && c.y > f.y && c.x === a.x && d.x === b.x && Math.abs(f.y + f.h - (c.y + c.h)) <= 2 && e.x === f.x && e.y > c.y + c.h - 2;
    check('1440 opening: feature spans columns 1–2 and rows 1–2; products 2–5 fill the right 2×2; product 6 starts the next row', ok, JSON.stringify(layout.items.slice(0, 6).map((i) => [i.slug, i.x, i.y, i.w, i.h])));
    const feat = await page.evaluate(() => {
      const item = document.querySelector('[data-feature]');
      const r = (sel) => { const b = item.querySelector(sel).getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom) }; };
      const li = item.getBoundingClientRect();
      const img = item.querySelector('.shelf-card__img');
      return { photo: r('.shelf-card__photo'), img: r('.shelf-card__img'), name: r('.shelf-card__name'), facts: r('.shelf-card__facts'), price: r('.shelf-card__price'), basket: r('.shelf-card__basket'), enquire: r('.shelf-card__enquire'), liBottom: Math.round(li.bottom), fit: getComputedStyle(img).objectFit, natural: [img.naturalWidth, img.naturalHeight] };
    });
    check('1440 feature: the photograph is square at about 628×628 and shows the whole source (no crop)', Math.abs(feat.photo.w - feat.photo.h) <= 1 && Math.abs(feat.photo.w - 628) <= 4 && feat.img.w === feat.photo.w && feat.img.h === feat.photo.h && feat.natural[0] === feat.natural[1], JSON.stringify({ photo: feat.photo, img: feat.img, natural: feat.natural }));
    check('1440 feature: one full-width stack — name within 40px of the photograph, then identity, price, Add to basket, Enquire on WhatsApp; spare height after it', feat.name.y - feat.photo.bottom <= 40 && feat.name.y > feat.photo.bottom && [feat.facts, feat.basket, feat.enquire].every((b) => b.x === feat.photo.x && Math.abs(b.w - feat.photo.w) <= 1) && feat.facts.bottom <= feat.price.y && feat.price.bottom <= feat.basket.y && feat.basket.bottom <= feat.enquire.y && feat.enquire.h <= 46 && feat.liBottom - feat.enquire.bottom > 40, JSON.stringify({ gap: feat.name.y - feat.photo.bottom, enquire: feat.enquire, liBottom: feat.liBottom }));
    // No hover magnification; Save is an outline control with a 44px target.
    await page.locator('[data-feature] .shelf-card__photo').hover(); await page.waitForTimeout(800);
    const still = await page.evaluate(() => ({ transform: getComputedStyle(document.querySelector('[data-feature] .shelf-card__img')).transform, save: (() => { const b = document.querySelector('[data-feature] [data-save-toggle]'); const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return { w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor, shadow: cs.boxShadow, disc: !!b.querySelector('.fp-save-visual') }; })() }));
    check('no hover zoom on shelf photographs; Save is a 44px outline control without a disc or shadow', still.transform === 'none' && still.save.w >= 44 && still.save.h >= 44 && /rgba\(0, 0, 0, 0\)|transparent/.test(still.save.bg) && still.save.shadow === 'none' && !still.save.disc, JSON.stringify(still));
    const type = await page.evaluate(() => { const n = getComputedStyle(document.querySelector('.shelf-card__name')); const i = getComputedStyle(document.querySelector('.shelf-card__identity')); const pr = getComputedStyle(document.querySelector('.shelf-card__price')); return { nameFont: n.fontFamily.split(',')[0], nameSize: parseFloat(n.fontSize), idFont: i.fontFamily.split(',')[0], idWeight: i.fontWeight, priceWeight: pr.fontWeight, prices: [...document.querySelector('[data-shop-item]').querySelectorAll('[data-card-price]')].length }; });
    check('type: names in the house serif at 19–21px, identity in the brand sans, the price once in regular/medium weight', /Fraunces/.test(type.nameFont) && type.nameSize >= 19 && type.nameSize <= 21 && /Jost/.test(type.idFont) && Number(type.priceWeight) <= 500 && type.prices === 1, JSON.stringify(type));
    check('1440 opening: the feature loads a source at least as wide as its slot (2× screen)', layout.natural >= layout.rendered * 1.5, `${layout.src} (${layout.natural}w) for ${layout.rendered}px`);
    const toolbar = await page.evaluate(() => ['[data-shelf-toggle]', '[data-shop-count]', '[data-shelf-city]', '[data-shelf-sort]'].map((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width > 0 ? Math.round(r.top) : null; }));
    check('1440 toolbar: Filters, result count, Recipient city and Sort on one line', toolbar.every((t) => t !== null && Math.abs(t - toolbar[0]) < 16), JSON.stringify(toolbar));
    // Every pictured design opens its own product (photograph and name).
    const links = await page.evaluate(() => [...document.querySelectorAll('[data-shop-item]')].map((item) => ({ slug: item.dataset.slug, hrefs: [...item.querySelectorAll('[data-journey-link]')].map((a) => new URL(a.href).pathname) })));
    check('every card: photograph and name open that design’s own product page', links.every((l) => l.hrefs.length === 2 && l.hrefs.every((h) => h === `/products/${l.slug}`)), links.filter((l) => !l.hrefs.every((h) => h === `/products/${l.slug}`)).map((l) => l.slug).join(','));
    if (shots) {
      const bar = await page.locator('[data-shelf-bar]').boundingBox();
      await page.screenshot({ path: `${shots}/desktop-opening-1440.png`, fullPage: true, clip: { x: 0, y: bar.y - 16, width: 1440, height: layout.items[6].y + layout.items[6].h - bar.y + 40 } });
    }
    // Rows align their actions whatever the name length.
    const rows = await page.evaluate(() => {
      const byRow = new Map();
      for (const item of [...document.querySelectorAll('[data-shop-item]:not([data-feature])')].slice(4, 16)) { const top = Math.round(item.getBoundingClientRect().top); const btn = item.querySelector('.shelf-card__enquire').getBoundingClientRect().top; byRow.set(top, [...(byRow.get(top) ?? []), Math.round(btn)]); }
      return [...byRow.values()];
    });
    check('ordinary rows: action blocks line up across each row', rows.length > 0 && rows.every((row) => Math.max(...row) - Math.min(...row) <= 1), JSON.stringify(rows));
    check('1440: no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // 2. One card per public bouquet: unique slugs, the ItemList, the count, real product pages.
  {
    const { ctx } = await context();
    const page = await ctx.newPage();
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    const s = await shelf(page);
    const list = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((node) => { const data = JSON.parse(node.textContent); return [data, ...(data['@graph'] ?? [])]; }).find((d) => d['@type'] === 'ItemList')?.itemListElement.map((item) => new URL(item.url).pathname.split('/').pop()) ?? []);
    const unique = new Set(s.slugs);
    check('one card per slug; the rendered set equals the ItemList (the published bouquet range)', unique.size === s.slugs.length && list.length === s.slugs.length && list.every((slug) => unique.has(slug)), `${s.slugs.length} cards, ${unique.size} slugs, ItemList ${list.length}`);
    check('the result count agrees with the visible cards', s.count === `${s.shown.length} bouquets` && s.shown.length === s.total, s.count);
    const status = await page.evaluate(async (slugs) => { const bad = []; for (const slug of slugs) { let code = await fetch(`/products/${slug}`).then((r) => r.status, () => 0);
      // A local static server answers with a slash redirect, which the page's CSP upgrades to https.
      if (code === 0) code = await fetch(`/products/${slug}/`).then((r) => r.status, () => 0); if (code !== 200) bad.push([slug, code]); } return bad; }, s.slugs);
    check('no unpublished records: every card’s product page answers 200', status.length === 0, JSON.stringify(status));
    await ctx.close();
  }

  // 3. Filters: a dual-membership bouquet, combined filters, zero results, reset, A–Z, legacy links, Back.
  {
    const { ctx } = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    const memberships = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-shop-item]')].map((item) => [item.dataset.slug, (item.dataset.flowers ?? '').split(' ')])));
    const dual = Object.entries(memberships).find(([, f]) => f.includes('roses') && f.includes('lilies'))?.[0];
    const roses = Object.values(memberships).filter((f) => f.includes('roses')).length;
    const lilies = Object.values(memberships).filter((f) => f.includes('lilies')).length;
    const either = Object.values(memberships).filter((f) => f.includes('roses') || f.includes('lilies')).length;
    await openPanel(page);
    await chip(page, 'flower', 'roses').click();
    let s = await shelf(page);
    check(`Roses: ${roses} designs${dual ? `, ${dual} among them` : ''}; feature span off; #flower=roses`, s.shown.length === roses && (!dual || s.shown.includes(dual)) && !s.featured && s.hash === '#flower=roses' && s.count === `Showing ${roses} of ${s.total} bouquets`, `${s.count} ${s.hash}`);
    const order = await page.evaluate(() => [...document.querySelectorAll('[data-shop-item]')].filter((i) => !i.hidden).map((i) => Number(i.dataset.order)));
    const firstVisible = await page.evaluate(() => [...document.querySelectorAll('[data-shop-item]')].find((i) => !i.hidden)?.dataset.slug);
    check('filtered: catalogue order (the feature loses its promotion and its span)', order.every((n, k) => k === 0 || n > order[k - 1]) && !s.featured, `${firstVisible} first; order ${order.slice(0, 6).join(',')}…`);
    await chip(page, 'flower', 'roses').click();
    await chip(page, 'flower', 'lilies').click();
    s = await shelf(page);
    check(`Lilies: ${lilies} designs${dual ? `, ${dual} among them` : ''}`, s.shown.length === lilies && (!dual || s.shown.includes(dual)), s.count);
    await chip(page, 'flower', 'roses').click();
    s = await shelf(page);
    check(`Roses or lilies: ${either} designs, each once (${dual ?? 'no dual design in this data'} appears once)`, s.shown.length === either && new Set(s.shown).size === s.shown.length && (!dual || s.shown.filter((x) => x === dual).length === 1) && s.count === `Showing ${either} of ${s.total} bouquets`, s.count);
    if (!dual) check('a bouquet with both roses and lilies exists in this data', false, 'none recorded');
    // Reset, then a combined occasion and colour (AND between facets).
    await page.locator('[data-shelf-panel] [data-filters-clear]').click();
    s = await shelf(page);
    check('Clear all: every bouquet, the feature span back, address without a selection', s.shown.length === s.total && s.featured && !/=/.test(s.hash), `${s.count} ${s.hash}`);
    const data = await page.evaluate(() => [...document.querySelectorAll('[data-shop-item]')].map((item) => ({ occ: (item.dataset.occasions ?? '').split(' ').filter(Boolean), col: (item.dataset.colours ?? '').split(' ').filter(Boolean) })));
    const pairs = [];
    for (const occ of new Set(data.flatMap((d) => d.occ))) for (const col of new Set(data.flatMap((d) => d.col))) pairs.push({ occ, col, n: data.filter((d) => d.occ.includes(occ) && d.col.includes(col)).length, occN: data.filter((d) => d.occ.includes(occ)).length, colN: data.filter((d) => d.col.includes(col)).length });
    const combo = pairs.filter((p) => p.n > 0 && p.n < Math.min(p.occN, p.colN)).sort((x, y) => y.n - x.n)[0];
    const none = pairs.find((p) => p.n === 0 && p.occN > 0 && p.colN > 0);
    if (combo) {
      await page.goto(`${PAGE}#occasion=${combo.occ}&colour=${combo.col}`, { waitUntil: 'networkidle' });
      s = await shelf(page);
      check(`occasion ${combo.occ} AND colour ${combo.col}: ${combo.n} designs; both chips pressed`, s.shown.length === combo.n && s.pressed === `colour:${combo.col},occasion:${combo.occ}` && !s.featured, `${s.count} [${s.pressed}]`);
      const occasionHref = await page.locator('[data-shop-item]:not([hidden]) [data-journey-link]').first().getAttribute('href');
      check('the occasion travels with the product links (enquiry context)', new URL(occasionHref, base).searchParams.get('occ') === combo.occ, occasionHref);
    } else check('a combined occasion and colour filter in this data', false, 'no pair narrows both');
    if (none) {
      await page.goto(`${PAGE}#occasion=${none.occ}&colour=${none.col}`, { waitUntil: 'networkidle' });
      s = await shelf(page);
      const pressedVisible = await page.evaluate(() => [...document.querySelectorAll('[data-filter-value][aria-pressed="true"]')].every((c) => !c.hidden));
      check(`zero results (${none.occ} + ${none.col}): empty state, selected chips stay removable`, s.shown.length === 0 && s.empty && pressedVisible && s.count === `Showing 0 of ${s.total} bouquets`, s.count);
      await page.locator('[data-shop-empty] [data-filters-clear]').click();
      s = await shelf(page);
      check('empty state Clear filters: the whole shelf, Featured order, feature span', s.shown.length === s.total && s.featured && !s.empty, s.count);
      await page.goBack(); await page.waitForTimeout(200);
      s = await shelf(page);
      check('browser Back: the zero-result selection returns', s.shown.length === 0 && s.empty && s.pressed === `colour:${none.col},occasion:${none.occ}`, `${s.hash} ${s.count}`);
      await page.goForward(); await page.waitForTimeout(200);
      s = await shelf(page);
      check('browser Forward: unfiltered again', s.shown.length === s.total && s.featured, s.count);
    } else check('a zero-result combination in this data', false, 'none');
    // A–Z: DOM (and keyboard) order is alphabetical, no feature span; Featured restores it.
    await page.locator('[data-shelf-sort]').selectOption('name');
    s = await shelf(page);
    const names = await page.evaluate(() => [...document.querySelectorAll('[data-shop-item]')].map((item) => item.dataset.name));
    const sorted = [...names].sort((x, y) => x.localeCompare(y, 'en', { sensitivity: 'base' }));
    check('Name A–Z: DOM order alphabetical, feature span off, #sort=name', JSON.stringify(names) === JSON.stringify(sorted) && !s.featured && s.hash === '#sort=name', `${names.slice(0, 3).join(', ')} … ${s.hash}`);
    await page.locator('[data-shelf-sort]').selectOption('featured');
    s = await shelf(page);
    const first = await page.evaluate(() => { const all = [...document.querySelectorAll('[data-shop-item]')]; const rest = all.slice(1).map((i) => Number(i.dataset.order)); return all[0]?.hasAttribute('data-feature') && rest.every((n, k) => k === 0 || n > rest[k - 1]); });
    check('back to Featured: the feature promoted and spanning again; the rest in catalogue order', s.featured && first && !/=/.test(s.hash), s.hash);
    // Legacy addresses.
    await page.goto(`${PAGE}?occasion=birthday&utm_source=audit`, { waitUntil: 'networkidle' });
    s = await shelf(page);
    check('legacy ?occasion=birthday: moved to the fragment (campaign query kept), Birthday selected', s.hash === '#occasion=birthday' && s.search === '?utm_source=audit' && s.pressed === 'occasion:birthday', `${s.search}${s.hash}`);
    for (const id of ['roses', 'lilies', 'mixed']) {
      await page.goto(`${PAGE}#${id}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
      s = await shelf(page);
      const inView = await page.evaluate(() => { const r = document.querySelector('[data-shelf-bar]').getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight / 2; });
      check(`legacy #${id}: that flower selected and the shelf in view`, s.pressed === `flower:${id}` && s.shown.length > 0 && s.shown.length < s.total && inView, `${s.count} inView=${inView}`);
    }
    // The guide's flower links filter the shelf in place.
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    await page.locator('[data-group-jump="lilies"]').click(); await page.waitForTimeout(400);
    const guideIds = await page.evaluate(() => ['roses', 'lilies', 'mixed'].filter((id) => document.getElementById(id)).length);
    check('with scripts the guide gives up the flower ids (the browser has no second target for #lilies)', guideIds === 0, String(guideIds));
    s = await shelf(page);
    check('guide link “Bouquets with lilies”: the shelf shows lilies', s.pressed === 'flower:lilies' && s.hash === '#flower=lilies', s.hash);
    check('filters: no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // 3b. The toolbar sticks under the site header while the shelf is in view and is released at its end.
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const { ctx } = await context({ width, height });
    const page = await ctx.newPage();
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    const at = (y) => page.evaluate((top) => { scrollTo({ top, behavior: 'instant' }); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { const header = document.querySelector('.site-header').getBoundingClientRect().bottom; const bar = document.querySelector('[data-shelf-bar]').getBoundingClientRect(); const grid = document.querySelector('[data-shelf-grid]').getBoundingClientRect(); const sticky = [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).position === 'sticky' && e.getBoundingClientRect().top < header + 80 && e.getBoundingClientRect().bottom > 0).map((e) => e.className.toString().split(' ')[0]); r({ header: Math.round(header), barTop: Math.round(bar.top), barBottom: Math.round(bar.bottom), gridBottom: Math.round(grid.bottom), sticky }); }))); }, y);
    const gridTop = await page.evaluate(() => document.querySelector('[data-shelf-grid]').getBoundingClientRect().top + scrollY);
    const gridEnd = await page.evaluate(() => document.querySelector('[data-shelf-grid]').getBoundingClientRect().bottom + scrollY);
    const mid = await at(gridTop + 1500);
    const deep = await at(gridEnd - height / 2);
    const after = await at(gridEnd + 400);
    check(`${width}: the toolbar sticks directly under the site header through the shelf (one sticky bar besides the header)`, Math.abs(mid.barTop - mid.header) <= 1 && Math.abs(deep.barTop - deep.header) <= 1 && mid.sticky.filter((c) => c !== 'site-header').length === 1, JSON.stringify({ mid, deep }));
    check(`${width}: released at the shelf's end`, after.barBottom <= after.gridBottom + 2 && after.barTop < after.header, JSON.stringify(after));
    await at(gridTop + 1500);
    await page.locator('[data-shelf-toggle]').click();
    const panel = await page.evaluate(() => { const r = document.querySelector('[data-shelf-panel]').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; });
    check(`${width}: the filter panel opens in view from deep in the list`, panel.top > 0 && panel.top < panel.vh / 3 && panel.bottom <= panel.vh, JSON.stringify(panel));
    await ctx.close();
  }

  // 4. Phone: two equal columns from the first row, one panel for filters and sort, 20px margins, 16px gutter.
  for (const width of [390, 320]) {
    const { ctx } = await context({ width, height: width === 390 ? 844 : 640, scale: 2 });
    const page = await ctx.newPage();
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    const g = await page.evaluate(() => {
      const items = [...document.querySelectorAll('[data-shop-item]')].slice(0, 4).map((item) => { const r = item.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; });
      const clipped = [...document.querySelectorAll('.shelf-card__enquire, .shelf-card__basket, [data-shelf-toggle], [data-shelf-city]')].filter((e) => e.getClientRects().length).filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth || e.getBoundingClientRect().height < 44).length;
      return { items, clipped, overflow: document.documentElement.scrollWidth - innerWidth, sort: getComputedStyle(document.querySelector('.shelf-bar__sort')).display };
    });
    const [p1, p2, p3] = g.items;
    check(`${width}: two equal columns from the first row (feature included), ${width === 390 ? '20px margins, 16px gutter' : 'no overflow'}`, p1[1] === p2[1] && p1[2] === p2[2] && p3[1] > p1[1] && p3[0] === p1[0] && (width !== 390 || (p1[0] === 20 && p2[0] - (p1[0] + p1[2]) === 16)), JSON.stringify(g.items));
    check(`${width}: no horizontal overflow; actions and controls unclipped and at least 44px; Sort only inside the panel`, g.overflow <= 0 && g.clipped === 0 && g.sort === 'none', JSON.stringify(g));
    if (shots) {
      const bar = await page.locator('[data-shelf-bar]').boundingBox();
      await page.evaluate((y) => scrollTo(0, y - 72), bar.y + (await page.evaluate(() => scrollY)));
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${shots}/phone-rows-${width}.png` });
    }
    const bar = await page.evaluate(() => { const r = (s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return b.width ? { top: Math.round(b.top), bottom: Math.round(b.bottom), right: Math.round(b.right) } : null; }; const bar = document.querySelector('[data-shelf-bar]').getBoundingClientRect(); const count = [...document.querySelectorAll('.shelf-bar__count-short, [data-shelf-count-narrow]')].find((e) => e.getClientRects().length); return { bar: Math.round(bar.height), toggle: r('[data-shelf-toggle]'), city: r('[data-shelf-city]'), count: count ? { text: count.textContent.trim(), size: parseFloat(getComputedStyle(count).fontSize) } : null, name: parseFloat(getComputedStyle(document.querySelector('.shelf-card__name')).fontSize) }; });
    check(`${width}: one toolbar row (Filter and sort + compact city), the count legible; names at 16–18px`, bar.bar <= 60 && bar.toggle && bar.city && bar.city.top >= bar.toggle.top - 8 && bar.city.bottom <= bar.toggle.bottom + 8 && bar.count && bar.count.size >= 12 && /bouquets/.test(bar.count.text) && bar.name >= 16 && bar.name <= 18, JSON.stringify(bar));
    // A long recipient city name: no clipping, no second row, no overflow.
    await page.evaluate(() => { localStorage.setItem('fresh_petals_destination_city', 'thiruvananthapuram'); localStorage.setItem('fresh_petals_destination_confirmed', 'thiruvananthapuram'); });
    await page.reload({ waitUntil: 'networkidle' });
    const long = await page.evaluate(() => { const c = document.querySelector('[data-shelf-city]'); const l = c.querySelector('[data-shelf-city-label]'); const r = c.getBoundingClientRect(); return { text: l.textContent, right: Math.round(r.right), vw: innerWidth, clipped: l.scrollHeight > l.clientHeight + 1 || l.scrollWidth > l.clientWidth + 1, bar: Math.round(document.querySelector('[data-shelf-bar]').getBoundingClientRect().height), overflow: document.documentElement.scrollWidth - innerWidth }; });
    check(`${width}: "Thiruvananthapuram" fits the city control without clipping or a second bar row`, long.text === 'Thiruvananthapuram' && !long.clipped && long.right <= long.vw && long.bar <= 60 && long.overflow <= 0, JSON.stringify(long));
    await page.evaluate(() => { localStorage.removeItem('fresh_petals_destination_city'); localStorage.removeItem('fresh_petals_destination_confirmed'); });
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('[data-shelf-toggle]').tap();
    const panel = await page.evaluate(() => ({ open: !document.querySelector('[data-shelf-panel]').hidden, sortRadios: [...document.querySelectorAll('[data-shelf-sort-radio]')].filter((r) => r.closest('fieldset').getClientRects().length).length, facets: [...document.querySelectorAll('[data-shelf-facet]')].filter((f) => !f.hidden).map((f) => f.dataset.shelfFacet) }));
    check(`${width}: "Filter and sort" opens one panel with Sort and the facets`, panel.open && panel.sortRadios === 2 && panel.facets.includes('flower'), JSON.stringify(panel));
    if (shots && width === 390) {
      await page.locator('[data-shelf-toggle]').scrollIntoViewIfNeeded();
      await page.evaluate(() => scrollBy(0, -72));
      await page.screenshot({ path: `${shots}/phone-panel-390.png` });
    }
    await page.locator('label:has([data-shelf-sort-radio][value="name"])').tap();
    const s = await shelf(page);
    check(`${width}: the panel's Name A–Z sorts the shelf`, s.hash === '#sort=name' && !s.featured, s.hash);
    await page.locator('[data-shelf-done]').tap();
    check(`${width}: "Show … bouquets" closes the panel`, await page.locator('[data-shelf-panel]').isHidden());
    await ctx.close();
  }

  // 5. An enquiry deep in the list with no city: nothing sent, the city step, then the same bouquet with that city once.
  {
    const { ctx, log } = await context({ width: 390, height: 844, scale: 2 });
    const page = await ctx.newPage();
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    const target = page.locator('[data-shop-item]').nth(8);
    const slug = await target.getAttribute('data-slug');
    const name = await target.getAttribute('data-name');
    const enquire = target.locator('[data-whatsapp-order-link]');
    await enquire.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await enquire.tap(); await page.waitForTimeout(500);
    const step = await page.evaluate(() => { const d = document.querySelector('[data-city-step]'); return { open: !!d?.open, focus: document.activeElement === d?.querySelector('select') }; });
    check(`card 9 (${name}), no city: nothing sent; the city step opens with its selector focused`, log.drafts.length === 0 && log.writes === 0 && step.open && step.focus, JSON.stringify(step));
    await page.locator('[data-city-step] select').selectOption('bengaluru');
    await page.locator('[data-city-step-continue]').tap(); await page.waitForTimeout(1200);
    const after = await page.evaluate(() => scrollY);
    const draft = log.drafts.at(-1) ?? '';
    const lines = draft.split('\n');
    check('continued enquiry: the same bouquet and Bengaluru, each named once; quote details kept', log.drafts.length === 1 && lines.filter((l) => l.includes(name)).length === 1 && lines.filter((l) => /^Recipient city:/.test(l)).join() === 'Recipient city: Bengaluru' && lines.some((l) => l.endsWith(`/products/${slug}`)) && lines.some((l) => /^Preferred delivery date:/.test(l)) && lines.some((l) => /^Locality or pincode:/.test(l)), draft.replace(/\n/g, ' | '));
    check('the shopper keeps their place in the list', Math.abs(after - before) < 4, `${before} → ${after}`);
    check('toolbar shows the chosen city', (await page.locator('[data-shelf-city-label]').textContent()).trim() === 'Bengaluru');
    // Change the city in the toolbar, then enquire about another card.
    await page.locator('[data-shelf-city]').scrollIntoViewIfNeeded();
    await page.locator('[data-shelf-city]').tap(); await page.waitForTimeout(300);
    const picker = await page.evaluate(() => { const d = document.querySelector('[data-shelf-city-picker]'); return !!d?.open && document.activeElement === d.querySelector('select'); });
    await page.locator('[data-shelf-city-picker] select').selectOption('hyderabad');
    await page.locator('[data-shelf-city-picker] [data-shelf-city-done]').tap(); await page.waitForTimeout(300);
    const label = (await page.locator('[data-shelf-city-label]').textContent()).trim();
    const returned = await page.evaluate(() => document.activeElement?.hasAttribute('data-shelf-city'));
    check('toolbar Recipient city opens the city picker (selector focused), shows the new city, focus returns', picker && label === 'Hyderabad' && returned, `${label} picker=${picker} returned=${returned}`);
    const other = page.locator('[data-shop-item]').nth(3);
    const otherName = await other.getAttribute('data-name');
    await other.locator('[data-whatsapp-order-link]').scrollIntoViewIfNeeded();
    await other.locator('[data-whatsapp-order-link]').tap(); await page.waitForTimeout(1200);
    const second = (log.drafts.at(-1) ?? '').split('\n');
    check(`another card (${otherName}) after the change: Hyderabad once, no city step`, log.drafts.length === 2 && second.filter((l) => /^Recipient city:/.test(l)).join() === 'Recipient city: Hyderabad' && second.filter((l) => l.includes(otherName)).length === 1 && !(await page.evaluate(() => document.querySelector('[data-city-step]').open)), second.join(' | '));
    // Save and basket.
    const save = page.locator('[data-shop-item]').nth(2).locator('[data-save-toggle]');
    await save.scrollIntoViewIfNeeded(); await save.tap();
    const saved = await save.getAttribute('aria-pressed');
    const add = page.locator('[data-shop-item]').nth(2).locator('[data-add-to-cart]');
    await add.tap(); await page.waitForTimeout(300);
    const cart = await page.evaluate(() => JSON.parse(localStorage.getItem('fresh_petals_cart') ?? '[]').map((item) => item.slug));
    const third = await page.locator('[data-shop-item]').nth(2).getAttribute('data-slug');
    check('save and Add to basket work on a shelf card', saved === 'true' && cart.includes(third), `saved ${saved}, basket ${cart.join(',')}`);
    check('nothing written to the enquiry log', log.writes === 0);
    await ctx.close();
  }

  // 6. Keyboard: the toolbar, the panel, a chip by Space, Escape back to Filters, then a card's links.
  {
    const { ctx } = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    await page.goto(PAGE, { waitUntil: 'networkidle' });
    await page.locator('[data-shelf-toggle]').focus();
    await page.keyboard.press('Enter');
    const open = await page.locator('[data-shelf-panel]').isVisible();
    const inside = await page.evaluate(() => !!document.activeElement?.closest('[data-shelf-panel]'));
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => (document.activeElement?.closest('[data-shelf-panel]') ? document.activeElement.textContent.trim().split(/\s+/)[0] : null));
    await chip(page, 'flower', 'lilies').focus(); await page.keyboard.press('Space');
    const s = await shelf(page);
    await page.keyboard.press('Escape');
    const back = await page.evaluate(() => document.activeElement?.hasAttribute('data-shelf-toggle') && document.querySelector('[data-shelf-panel]').hidden);
    check('keyboard: Enter opens the panel and moves focus into it, Tab moves through its controls, Space toggles a chip, Escape closes it and returns focus', open && inside && Boolean(first) && s.pressed === 'flower:lilies' && back, `${first} ${s.pressed} back=${back}`);
    const order = await page.evaluate(() => { const item = [...document.querySelectorAll('[data-shop-item]')].find((i) => !i.hidden); return [...item.querySelectorAll('a, button')].filter((e) => e.tabIndex >= 0).map((e) => e.getAttribute('aria-label') ?? e.textContent.trim()); });
    check('keyboard order in a card matches the visual order: save, name, Add to basket, Enquire on WhatsApp (the photograph is not a second stop)', order.length === 4 && /^Save /.test(order[0]) && /^Add .* to basket$/.test(order[2]) && /^Enquire on WhatsApp about /.test(order[3]), order.join(' | '));
    const visual = await page.evaluate(() => { const item = [...document.querySelectorAll('[data-shop-item]')].find((i) => !i.hidden); const b = item.querySelector('.shelf-card__basket').getBoundingClientRect(); const e = item.querySelector('.shelf-card__enquire').getBoundingClientRect(); const p = item.querySelector('.shelf-card__price').getBoundingClientRect(); return { price: p.bottom <= b.top, basket: b.bottom <= e.top, label: [item.querySelector('.shelf-card__basket').textContent.trim(), item.querySelector('.shelf-card__enquire').textContent.trim()] }; });
    check('visual order: the price, then the outlined "Add to basket", then the solid "Enquire on WhatsApp" (sentence case)', visual.price && visual.basket && visual.label[0] === 'Add to basket' && visual.label[1] === 'Enquire on WhatsApp', JSON.stringify(visual));
    await ctx.close();
  }

  // 7. Without JavaScript: the whole catalogue with real product links, safe enquiry fallbacks, useful anchors.
  {
    const { ctx } = await context({ width: 390, height: 844, js: false });
    const page = await ctx.newPage();
    await page.goto(`${PAGE}?occasion=birthday`);
    const nojs = await page.evaluate(() => ({
      items: document.querySelectorAll('[data-shop-item]').length,
      hidden: document.querySelectorAll('[data-shop-item][hidden]').length,
      links: [...document.querySelectorAll('[data-shop-item] h3 a')].every((a) => /^\/products\/[a-z0-9-]+$/.test(a.getAttribute('href'))),
      enquiries: [...document.querySelectorAll('[data-shop-item] [data-whatsapp-order-link]')].every((a) => /^\/products\/[a-z0-9-]+#recipient-city$/.test(a.getAttribute('href'))),
      controls: ['[data-shelf-toggle]', '.shelf-bar__sort'].map((s) => getComputedStyle(document.querySelector(s)).display),
      cityLink: document.querySelector('[data-shelf-city]').getAttribute('href'),
      anchors: ['roses', 'lilies', 'mixed'].filter((id) => document.getElementById(id)?.querySelector('a[href^="/products/"]')),
    }));
    check('no JS: every bouquet listed and visible, real product links, enquiries lead to the product page’s city step', nojs.items > 0 && nojs.hidden === 0 && nojs.links && nojs.enquiries, JSON.stringify(nojs));
    check('no JS: filter and sort controls not offered; the city link opens the city list; #roses, #lilies, #mixed land on named designs', nojs.controls.every((d) => d === 'none') && nojs.cityLink === '/locations' && nojs.anchors.length === 3, JSON.stringify({ controls: nojs.controls, anchors: nojs.anchors }));
    await ctx.close();
  }

  // 8. Another collection with the shared card keeps its grid card.
  {
    const { ctx } = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (error) => errors.push(error.message));
    const response = await page.goto(`${base}/categories/rose`, { waitUntil: 'networkidle' });
    const other = await page.evaluate(() => ({ shelf: !!document.querySelector('[data-shelf]'), shelfCards: document.querySelectorAll('[data-shelf-card]').length, cards: document.querySelectorAll('article.fp-card').length, basket: document.querySelectorAll('article.fp-card [data-add-to-cart]').length, enquire: document.querySelectorAll('article.fp-card [data-whatsapp-order-link]').length, view: document.querySelectorAll('article.fp-card a[data-journey-link]').length }));
    check('/categories/rose: unchanged grid cards (no shelf), each with view, basket and enquiry', response.status() === 200 && !other.shelf && other.shelfCards === 0 && other.cards > 0 && other.basket === other.cards && other.enquire === other.cards && other.view >= other.cards * 2 && errors.length === 0, JSON.stringify(other));
    await ctx.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} bouquet shelf checks passed on ${base}`);
process.exit(failed ? 1 : 0);
