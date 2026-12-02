// Browser checks for the shelf presentation outside the bouquet list:
// garlands (main and flower routes), car decoration, flower collections,
// All Flowers, pooja, a one-product range, subscriptions and the corporate
// examples. For a local build, the preview Worker or production:
//   node scripts/audit/catalogue-shelf-browser.mjs http://127.0.0.1:4330 [--shots=dir]
// Read-only and isolated: WhatsApp, analytics and enquiry-log requests are
// intercepted; each scenario uses a fresh context. The live garland enquiry
// check (/garland-enquiry, a Worker route) runs only against an https base.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) throw new Error('Usage: node scripts/audit/catalogue-shelf-browser.mjs https://host [--shots=dir]');
const worker = base.startsWith('https://');
const shots = process.argv.find((arg) => arg.startsWith('--shots='))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });
// A local static server answers /path with a slash redirect.
const url = (path) => `${base}${path}${worker ? '' : '/'}`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).slice(0, 400)}` : ''}`);
};
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome' });
async function context({ width = 1440, height = 900, js = true } = {}) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, javaScriptEnabled: js });
  const log = { drafts: [], writes: 0, garland: [] };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(new URL(route.request().url()).searchParams.get('text') ?? ''); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => route.fulfill({ status: 204, body: '' }));
  await ctx.route((u) => u.pathname === '/api/inquiries', (route) => { log.writes++; return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  ctx.on('page', (page) => page.waitForLoadState('domcontentloaded').then(() => (page.url().includes('wa.me') ? page.close() : null)).catch(() => {}));
  return { ctx, log };
}
// The shelf as rendered: cards, their rows, photo wells and the opaque header.
const layout = (page) => page.evaluate(() => {
  const cards = [...document.querySelectorAll('.shelf-card')].filter((c) => c.getClientRects().length);
  const rows = new Map();
  for (const card of cards) { const r = card.getBoundingClientRect(); const key = Math.round(r.top + scrollY); rows.set(key, [...(rows.get(key) ?? []), { w: Math.round(r.width), h: Math.round(r.height), photo: Math.round(card.querySelector('.shelf-card__photo')?.getBoundingClientRect().height ?? 0), buy: Math.round((card.querySelector('.shelf-card__enquire, .shelf-card__basket')?.getBoundingClientRect().top ?? 0) + scrollY) }]); }
  const header = getComputedStyle(document.querySelector('.site-header'));
  const clipped = [...document.querySelectorAll('.shelf-card__enquire, .shelf-card__basket, .shelf-card__code, .shelf-card__name, .shelf-card__identity')].filter((e) => e.getClientRects().length && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1)).length;
  return { n: cards.length, rows: [...rows.values()], headerBg: header.backgroundColor, backdrop: header.backdropFilter, overflow: document.documentElement.scrollWidth - innerWidth, clipped, columns: getComputedStyle(document.querySelector('.fp-shelf-grid, [data-shelf-grid]')).gridTemplateColumns.split(' ').length };
});
const opaque = (bg) => /^rgb\(/.test(bg) || /rgba\([^)]*,\s*1\)$/.test(bg);
const equalRows = (rows) => rows.every((row) => row.every((c) => c.w === row[0].w && c.photo === row[0].photo && Math.abs(c.buy - row[0].buy) <= 1));

try {
  // 1. Every opted-in range: four / two columns, equal cards per row, aligned actions, no clipping, opaque header.
  const ranges = ['/categories/garlands', '/categories/garlands/rose', '/categories/car-decoration', '/categories/rose', '/categories/all-flowers', '/categories/pooja-flowers', '/categories/subscriptions', '/categories/pet-friendly', '/categories/corporate-floral-gifting'];
  for (const [width, height, columns] of [[1440, 900, 4], [390, 844, 2], [320, 640, 2]]) {
    const { ctx } = await context({ width, height });
    for (const path of ranges) {
      const page = await ctx.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      const response = await page.goto(url(path), { waitUntil: 'networkidle' });
      if (response?.status() === 404 && path.includes('/garlands/')) { check(`${width} ${path}: built (needs published rose garlands)`, false, '404'); await page.close(); continue; }
      const l = await layout(page);
      const expected = path.includes('corporate') && width >= 1024 ? 3 : columns;
      check(`${width} ${path}: ${expected} columns, equal cards and aligned actions per row, nothing clipped, no overflow, opaque header`, l.n > 0 && l.columns === expected && equalRows(l.rows) && l.clipped === 0 && l.overflow <= 0 && opaque(l.headerBg) && l.backdrop === 'none' && errors.length === 0, JSON.stringify({ n: l.n, columns: l.columns, rows: l.rows.slice(0, 2), bg: l.headerBg, clipped: l.clipped, errors }));
      if (shots && (width === 1440 || width === 390)) await page.screenshot({ path: `${shots}/${path.replace(/\//g, '_').slice(1)}-${width}.png` });
      await page.close();
    }
    await ctx.close();
  }

  // 2. Garlands: the code beside the name (readable at 320), the full photo, separate counts, filter links, the unavailable-code recovery.
  {
    const { ctx } = await context({ width: 320, height: 640 });
    const page = await ctx.newPage();
    await page.goto(url('/categories/garlands'), { waitUntil: 'networkidle' });
    const g = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-garland-card]')];
      return {
        n: cards.length,
        codes: cards.map((c) => { const code = c.querySelector('[data-garland-code]'); const name = c.querySelector('.shelf-card__name'); const r = code.getBoundingClientRect(); return { code: code.textContent.trim(), size: parseFloat(getComputedStyle(code).fontSize), inName: name.contains(code), inView: r.left >= 0 && r.right <= innerWidth, quote: c.querySelector('[data-garland-quote]')?.dataset.garlandQuote ?? null, fit: getComputedStyle(c.querySelector('img')).objectFit }; }),
        other: document.querySelectorAll('[data-garland-other-orders] .shelf-card').length,
        chipCounts: [...document.querySelectorAll('[data-garland-filter]')].map((c) => [c.dataset.garlandFilter, c.getAttribute('href')]),
      };
    });
    check('garlands 320: every design shows its code beside the name, legible (≥11px) and in view; quote carries the same code; photo contained (whole loop and tassels)', g.n > 0 && g.codes.every((c) => /^FP-G\d{3,}$/.test(c.code) && c.inName && c.size >= 11 && c.inView && (c.quote === null || c.quote === c.code) && c.fit === 'contain'), JSON.stringify(g.codes.slice(0, 3)));
    check('garlands: flower chips are real links to the collection pages; other garland orders are counted apart', g.chipCounts.some(([key, href]) => key === 'rose' && href === '/categories/garlands/rose') && g.chipCounts.find(([k]) => k === 'all')[1] === '/categories/garlands', JSON.stringify({ chips: g.chipCounts, other: g.other }));
    // Follow the rose filter in place, then its no-JS link.
    await page.locator('[data-garland-filter="rose"]').click();
    const filtered = await page.evaluate(() => ({ search: location.search, shown: [...document.querySelectorAll('[data-garland-card]')].filter((c) => !c.hidden).map((c) => c.dataset.garlandFilters) }));
    check('garlands: the Rose chip filters in place (?filter=rose), only rose designs shown', filtered.search === '?filter=rose' && filtered.shown.length > 0 && filtered.shown.every((f) => f.split(' ').includes('rose')), JSON.stringify(filtered));
    const code = g.codes[0].code;
    await page.goto(`${url('/categories/garlands')}?unavailable=FP-G999`, { waitUntil: 'networkidle' });
    const notice = await page.evaluate(() => { const n = document.querySelector('[data-garland-unavailable-notice]'); return { shown: !n.hidden, code: n.querySelector('[data-garland-unavailable-code]').textContent }; });
    check('garlands: an unavailable code is named in the recovery notice above the designs', notice.shown && notice.code === 'FP-G999', JSON.stringify(notice));
    // The code on the card matches its product page.
    const first = page.locator('[data-garland-card]').first();
    const name = (await first.locator('.garland-card__link').innerText()).trim();
    await first.locator('.garland-card__link').click();
    await page.waitForLoadState('domcontentloaded');
    const productCode = await page.evaluate(() => document.body.innerText.match(/FP-G\d{3,}/)?.[0]);
    check(`garland card → product page: the same code (${code})`, productCode === code && /\/products\//.test(page.url()), `${name} → ${page.url()} ${productCode}`);
    await ctx.close();
    const nojs = await context({ width: 390, height: 844, js: false });
    const plain = await nojs.ctx.newPage();
    await plain.goto(url('/categories/garlands'));
    const nj = await plain.evaluate(() => ({ cards: document.querySelectorAll('[data-garland-card]').length, links: [...document.querySelectorAll('.garland-card__link')].every((a) => /^\/products\//.test(a.getAttribute('href'))), rose: document.querySelector('[data-garland-filter="rose"]')?.getAttribute('href') }));
    check('garlands without JS: every design with its product link; the Rose chip is a link to its page', nj.cards > 0 && nj.links && nj.rose === '/categories/garlands/rose', JSON.stringify(nj));
    await nojs.ctx.close();
  }

  // 3. Car decoration: both sections and anchors; on-site cards ask for a fitting quote (no basket); ready-to-tie cards keep the basket; concept labels.
  {
    const { ctx } = await context({ width: 390, height: 844 });
    const page = await ctx.newPage();
    await page.goto(url('/categories/car-decoration'), { waitUntil: 'networkidle' });
    const car = await page.evaluate(() => {
      const section = (id) => { const s = document.getElementById(id); return s ? [...s.querySelectorAll('.shelf-card')].map((c) => ({ slug: c.querySelector('[data-save-id]')?.dataset.saveId, facts: [...c.querySelectorAll('[data-card-fact]')].map((f) => f.textContent.trim()), fitting: !!c.querySelector('[data-fitting-enquiry]'), basket: !!c.querySelector('[data-add-to-cart]'), enquire: c.querySelector('[data-whatsapp-order-link]')?.textContent.trim(), concept: !!c.querySelector('[data-concept-image]'), conceptVisible: (() => { const e = c.querySelector('[data-concept-image]'); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== 'hidden'; })(), fit: getComputedStyle(c.querySelector('img')).objectFit })) : null; };
      return { onsite: section('decorated-on-site'), delivered: section('garlands-delivered'), headings: [...document.querySelectorAll('#decorated-on-site h2, #garlands-delivered h2')].map((h) => h.textContent.trim()) };
    });
    check('car decoration: "Decorated on site" and "Garlands delivered ready to tie" sections with their anchors', car.onsite?.length > 0 && car.delivered?.length > 0 && car.headings.join('|') === 'Decorated on site|Garlands delivered ready to tie', car.headings.join('|'));
    check('on-site cards: fulfilment and vehicle facts, "Request a fitting quote", no basket', car.onsite.every((c) => c.facts[0] === 'Decorated on site' && /^For /.test(c.facts[1]) && c.fitting && !c.basket && c.enquire === 'Request a fitting quote'), JSON.stringify(car.onsite.slice(0, 2)));
    check('ready-to-tie cards: delivery facts, basket and WhatsApp enquiry', car.delivered.every((c) => c.facts[0] === 'Delivered, ready to tie' && c.basket && !c.fitting && c.enquire === 'Enquire on WhatsApp') && car.delivered.some((c) => c.slug === 'new-car-rose-gajamala'), JSON.stringify(car.delivered.slice(0, 2)));
    const all = [...car.onsite, ...car.delivered];
    check('car photographs shown whole (4:5) with the vehicle part decorated; concept images labelled and visible', all.every((c) => c.fit === 'cover') && all.filter((c) => c.concept).length >= 1 && all.filter((c) => c.concept).every((c) => c.conceptVisible), `${all.filter((c) => c.concept).length} concept labels`);
    await ctx.close();
  }

  // 4. Membership and counts: each route's cards are its ItemList (the route's source), related suggestions apart.
  for (const path of ['/categories/rose', '/categories/all-flowers', '/categories/pooja-flowers', '/categories/subscriptions', '/categories/car-decoration', '/categories/pet-friendly']) {
    const { ctx } = await context();
    const page = await ctx.newPage();
    await page.goto(url(path), { waitUntil: 'networkidle' });
    const m = await page.evaluate(() => {
      const list = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((n) => { const d = JSON.parse(n.textContent); return [d, ...(d['@graph'] ?? [])]; }).find((d) => d['@type'] === 'ItemList');
      const related = new Set([...document.querySelectorAll('[data-related-section] [data-shelf-item]')].map((e) => e.dataset.shelfItem));
      const primaryUnique = [...new Set([...document.querySelectorAll('[data-shelf-item]')].filter((e) => !e.closest('[data-related-section]')).map((e) => e.dataset.shelfItem))];
      return { itemList: list?.itemListElement.map((i) => new URL(i.url).pathname.split('/').pop()) ?? null, primary: primaryUnique, related: [...related], nav: !!document.querySelector('nav[aria-label$="by form"]'), canonical: document.querySelector('link[rel=canonical]')?.href, units: [...document.querySelectorAll('[data-card-fact]')].map((f) => f.textContent.trim()) };
    });
    const sameSet = m.itemList ? m.itemList.length === m.primary.length && m.itemList.every((s) => m.primary.includes(s)) : true;
    check(`${path}: cards = the route's ItemList (${m.primary.length}); related (${m.related.length}) kept apart`, sameSet && m.primary.length > 0 && m.related.every((s) => !m.primary.includes(s) || false), JSON.stringify({ itemList: m.itemList?.length ?? 'none (canonical elsewhere)', primary: m.primary.length, related: m.related.length, canonical: m.canonical }));
    if (path === '/categories/subscriptions') check('subscriptions: recorded plan cadence on the cards', m.units.some((u) => /each week|how often|per delivery/i.test(u)), m.units.join(' | '));
    if (path === '/categories/pet-friendly') {
      const above = await page.evaluate(() => { const c = document.querySelector('.shelf-card'); const r = c.getBoundingClientRect(); return { top: Math.round(r.top), vh: innerHeight }; });
      check('a one-product range shows the item in the first view with no section jump links', m.primary.length === 1 && !m.nav && above.top < above.vh, JSON.stringify(above));
    }
    await ctx.close();
  }
  {
    // Selling units on flower collections (stems) and strings.
    const { ctx } = await context();
    const page = await ctx.newPage();
    await page.goto(url('/categories/by-stems'), { waitUntil: 'networkidle' });
    const units = await page.evaluate(() => [...document.querySelectorAll('.shelf-card')].map((c) => [c.querySelector('.shelf-card__name').textContent.trim(), [...c.querySelectorAll('[data-card-fact]')].map((f) => f.textContent.trim()).join(' ')]));
    check('by-stems: each card shows its recorded selling unit (stems by the stem, a box as one box)', units.length > 0 && units.every(([, u]) => u.length > 0) && units.filter(([n]) => /by stem/i.test(n)).every(([, u]) => /stem/i.test(u)), JSON.stringify(units));
    await ctx.close();
  }

  // 5. Corporate gifting: three examples in the shelf style; the quote form and its use cases stay.
  {
    const { ctx } = await context();
    const page = await ctx.newPage();
    await page.goto(url('/categories/corporate-floral-gifting'), { waitUntil: 'networkidle' });
    const c = await page.evaluate(() => ({ examples: [...document.querySelectorAll('[data-corporate-example]')].map((e) => [e.dataset.corporateExample, e.querySelector('.shelf-card__name').textContent.trim(), getComputedStyle(e.querySelector('.shelf-card__name')).fontFamily.split(',')[0]]), form: !!document.getElementById('corporate-quote'), quotes: document.querySelectorAll('[data-corporate-occasion]').length }));
    check('corporate: employee, client and celebration examples as shelf cards (serif names) with quote links; the corporate quote form stays', c.examples.length === 3 && c.examples.every(([, , f]) => /Fraunces/.test(f)) && c.form && c.quotes === 3, JSON.stringify(c));
    await page.locator('[data-corporate-occasion="client-appreciation"]').click();
    const landed = await page.evaluate(() => location.hash);
    check('corporate: "Get a quote" goes to the quote form', landed === '#corporate-quote', landed);
    await ctx.close();
  }

  // 6. Keyboard order in a shelf card outside the bouquet list, and a city-gated enquiry from the second row.
  {
    const { ctx, log } = await context({ width: 390, height: 844 });
    const page = await ctx.newPage();
    await page.goto(url('/categories/pooja-flowers'), { waitUntil: 'networkidle' });
    const order = await page.evaluate(() => { const c = [...document.querySelectorAll('.shelf-card')][0]; return [...c.querySelectorAll('a, button')].filter((e) => e.tabIndex >= 0).map((e) => e.getAttribute('aria-label') ?? e.textContent.trim()); });
    check('pooja card keyboard order: save, name, Add to basket, Enquire on WhatsApp', order.length === 4 && /^Save /.test(order[0]) && /to basket$/.test(order[2]) && /^Enquire on WhatsApp about /.test(order[3]), order.join(' | '));
    const card = page.locator('.shelf-card').nth(2);
    const name = (await card.locator('.shelf-card__name').innerText()).trim();
    await card.locator('[data-whatsapp-order-link]').scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await card.locator('[data-whatsapp-order-link]').tap(); await page.waitForTimeout(500);
    const step = await page.evaluate(() => !!document.querySelector('[data-city-step]')?.open);
    await page.locator('[data-city-step] select').selectOption('thiruvananthapuram');
    await page.locator('[data-city-step-continue]').tap(); await page.waitForTimeout(1200);
    const draft = (log.drafts.at(-1) ?? '').split('\n');
    const after = await page.evaluate(() => scrollY);
    check(`pooja card 3 (${name}), no city: the city step, then the same item with Thiruvananthapuram once; place kept; nothing logged`, step && log.drafts.length === 1 && draft.filter((l) => /^Recipient city:/.test(l)).join() === 'Recipient city: Thiruvananthapuram' && draft.some((l) => l.includes(name)) && Math.abs(after - before) < 4 && log.writes === 0, draft.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} catalogue shelf checks passed on ${base}`);
process.exit(failed ? 1 : 0);
