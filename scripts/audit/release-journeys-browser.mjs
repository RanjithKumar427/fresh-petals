// Release journeys across the homepage entrance and the catalogue (PR #19 +
// PR #20), for the integration preview or production:
//   node scripts/audit/release-journeys-browser.mjs https://host [--shots=dir]
// Read-only and isolated: every WhatsApp, analytics and enquiry-log request is
// intercepted and answered locally; each journey uses a fresh context.
// The garland enquiry runs through /garland-enquiry (a Worker route), so the
// garland checks that need it run only against an https base.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) throw new Error('Usage: node scripts/audit/release-journeys-browser.mjs https://host [--shots=dir]');
const worker = base.startsWith('https://');
const shots = process.argv.find((arg) => arg.startsWith('--shots='))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });
const url = (path) => `${base}${path}${worker || path.includes('?') || path === '/' ? '' : '/'}`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${String(detail).slice(0, 500)}` : ''}`);
};
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome' });
async function context({ width, height, city = null }) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
  const log = { drafts: [], writes: 0, analytics: 0, garland: [] };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(new URL(route.request().url()).searchParams.get('text') ?? ''); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => { log.analytics++; return route.fulfill({ status: 204, body: '' }); });
  await ctx.route((u) => u.pathname === '/api/inquiries', (route) => { log.writes++; return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  // The garland check answers with a redirect to WhatsApp: recorded, not followed out.
  await ctx.route((u) => u.pathname === '/garland-enquiry', async (route) => {
    log.garland.push(route.request().url());
    const response = await route.fetch({ maxRedirects: 0 }).catch(() => null);
    const location = response?.headers()['location'] ?? '';
    if (/wa\.me|api\.whatsapp\.com/.test(location)) { log.drafts.push(new URL(location).searchParams.get('text') ?? ''); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }); }
    return response ? route.fulfill({ response }) : route.abort();
  });
  if (city) await ctx.addInitScript((slug) => { localStorage.setItem('fresh_petals_destination_city', slug); localStorage.setItem('fresh_petals_destination_confirmed', slug); }, city);
  ctx.on('page', (page) => page.waitForLoadState('domcontentloaded').then(() => (/wa\.me|intercepted/.test(page.url()) ? page.close() : null)).catch(() => {}));
  return { ctx, log };
}
const touchScroll = async (page, dy) => {
  const cdp = await page.context().newCDPSession(page);
  const y0 = dy > 0 ? 700 : 260;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: y0 }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y: y0 - (dy * i) / 10 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
};
const lines = (draft) => draft.split('\n');

try {
  // 1. From a paused midpoint of the entrance: Shop bouquets, then a quote for a card below the first row, no city yet.
  for (const [width, height, input] of [[1440, 900, 'wheel'], [390, 844, 'touch']]) {
    const { ctx, log } = await context({ width, height });
    const page = await ctx.newPage();
    await page.goto(url('/'));
    await page.waitForFunction(() => document.querySelector('[data-studio]')?.dataset.state === 'ready', null, { timeout: 15000 });
    await page.mouse.move(width / 2, height / 2);
    for (let i = 0; i < 14; i++) {
      const progress = await page.evaluate(() => Number(document.querySelector('[data-studio]').dataset.progress));
      if (progress >= 0.45) break;
      if (input === 'wheel') await page.mouse.wheel(0, 40); else await touchScroll(page, 40);
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(600);
    const mid = await page.evaluate(() => ({ progress: Number(document.querySelector('[data-studio]').dataset.progress), y: Math.round(scrollY) }));
    if (shots) await page.screenshot({ path: `${shots}/entrance-midpoint-${width}.png` });
    await Promise.all([page.waitForURL(/\/categories\/bouquets/), input === 'wheel' ? page.locator('[data-studio-shop]').click() : page.locator('[data-studio-shop]').tap()]);
    await page.waitForLoadState('networkidle');
    check(`${width} ${input}: paused at the midpoint (${mid.progress}), Shop bouquets opens the bouquet collection`, mid.progress >= 0.4 && mid.progress <= 0.75 && /\/categories\/bouquets/.test(page.url()), page.url());
    const card = page.locator('[data-shop-item]').nth(width >= 1024 ? 6 : 3);
    const slug = await card.getAttribute('data-slug');
    const name = await card.getAttribute('data-name');
    const enquire = card.locator('[data-whatsapp-order-link]');
    await enquire.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    if (input === 'wheel') await enquire.click(); else await enquire.tap();
    await page.waitForTimeout(500);
    const gate = await page.evaluate(() => ({ step: !!document.querySelector('[data-city-step]')?.open }));
    const nothing = log.drafts.length === 0 && log.writes === 0;
    await page.locator('[data-city-step] select').selectOption('bengaluru');
    if (input === 'wheel') await page.locator('[data-city-step-continue]').click(); else await page.locator('[data-city-step-continue]').tap();
    await page.waitForTimeout(1500);
    const draft = lines(log.drafts.at(-1) ?? '');
    const after = await page.evaluate(() => scrollY);
    check(`${width}: card below the first row (${name}), no city: nothing sent; city step; Bengaluru → the unsent draft names that bouquet and Bengaluru once, with date and locality fields; place kept`,
      nothing && gate.step && log.drafts.length === 1 && draft.filter((l) => l.includes(name)).length === 1 && draft.filter((l) => /^Recipient city:/.test(l)).join() === 'Recipient city: Bengaluru' && draft.some((l) => l.endsWith(`/products/${slug}`)) && draft.some((l) => /^Preferred delivery date:/.test(l)) && draft.some((l) => /^Locality or pincode:/.test(l)) && Math.abs(after - before) < 4 && log.writes === 0,
      draft.join(' | '));
    if (shots) await page.screenshot({ path: `${shots}/bouquets-after-quote-${width}.png` });
    await ctx.close();
  }

  // 2. Garlands: follow a flower filter, match the code to its product page and its enquiry, and an unavailable code.
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const { ctx, log } = await context({ width, height, city: 'bengaluru' });
    const page = await ctx.newPage();
    await page.goto(url('/categories/garlands'), { waitUntil: 'networkidle' });
    const rose = page.locator('[data-garland-filter="rose"]');
    const roseHref = await rose.getAttribute('href');
    await page.goto(url(roseHref), { waitUntil: 'networkidle' });
    const cards = await page.evaluate(() => [...document.querySelectorAll('[data-garland-card]')].map((c) => ({ code: c.querySelector('[data-garland-code]').textContent.trim(), href: c.querySelector('.garland-card__link').getAttribute('href'), filters: c.dataset.garlandFilters, img: (() => { const i = c.querySelector('img'); return { src: i.currentSrc, fit: getComputedStyle(i).objectFit, fixture: /fixture-garlands/.test(i.currentSrc) }; })() })));
    check(`${width}: the Rose filter link (${roseHref}) lists rose designs with their codes`, roseHref === '/categories/garlands/rose' && cards.length > 0 && cards.every((c) => c.filters.split(' ').includes('rose') && /^FP-G\d{3,}$/.test(c.code)), JSON.stringify(cards.map((c) => c.code)));
    const photos = cards.map((c) => (c.img.fixture ? `${c.code}: fixture stand-in photo` : `${c.code}: approved photo`));
    check(`${width}: garland photographs contained (whole loop and tassels); fixture-only images named`, cards.every((c) => c.img.fit === 'contain'), photos.join('; '));
    if (shots) await page.screenshot({ path: `${shots}/garlands-rose-${width}.png` });
    const first = cards[0];
    await page.goto(url(first.href), { waitUntil: 'networkidle' });
    const productCode = await page.evaluate(() => document.body.innerText.match(/FP-G\d{3,}/)?.[0]);
    check(`${width}: ${first.code} card → product page shows the same code`, productCode === first.code, `${first.href} → ${productCode}`);
    if (worker) {
      await page.goto(url('/categories/garlands/rose'), { waitUntil: 'networkidle' });
      const quote = page.locator(`[data-garland-quote="${first.code}"]`);
      if (width >= 1024) await quote.click(); else await quote.tap();
      await page.waitForTimeout(2500);
      const sent = log.garland.at(-1) ?? '';
      const draft = lines(log.drafts.at(-1) ?? '');
      check(`${width}: the garland enquiry carries ${first.code}, quantity and the city to /garland-enquiry; the draft names the code and Bengaluru once`, new URL(sent || 'https://x/').searchParams.get('code') === first.code && new URL(sent || "https://x/").searchParams.get("qty") === "1" && draft.some((l) => l.includes(first.code)) && draft.filter((l) => /^Recipient city:/.test(l)).join() === 'Recipient city: Bengaluru', `${sent} | ${draft.join(' | ')}`);
      const unavailable = await page.request.get(`${base}/garland-enquiry?code=FP-G999&quantity=1&city=bengaluru`, { maxRedirects: 0 });
      const location = unavailable.headers()['location'] ?? '';
      check(`${width}: an unavailable code returns to the garland list naming it`, /\/categories\/garlands\?unavailable=FP-G999/.test(location), `${unavailable.status()} ${location}`);
      if (location) {
        await page.goto(new URL(location, base).toString(), { waitUntil: 'networkidle' });
        const notice = await page.evaluate(() => { const n = document.querySelector('[data-garland-unavailable-notice]'); return !n.hidden && n.textContent.includes('FP-G999'); });
        check(`${width}: the recovery notice is shown above the designs`, notice);
      }
    }
    check(`${width}: no enquiry-log writes during the garland journey`, log.writes === 0);
    await ctx.close();
  }

  // 3. Car decoration: an on-site fitting quote, the ready-to-tie New Car Rose Gajamala, and a mixed legacy basket.
  {
    const { ctx, log } = await context({ width: 390, height: 844, city: 'bengaluru' });
    const page = await ctx.newPage();
    await page.goto(url('/categories/car-decoration'), { waitUntil: 'networkidle' });
    const onsite = page.locator('#decorated-on-site .shelf-card').first();
    const onsiteName = (await onsite.locator('.shelf-card__name').innerText()).trim();
    await onsite.locator('[data-whatsapp-order-link]').scrollIntoViewIfNeeded();
    await onsite.locator('[data-whatsapp-order-link]').tap(); await page.waitForTimeout(1200);
    const fitting = lines(log.drafts.at(-1) ?? '');
    check(`on-site fitting (${onsiteName}): one fitting enquiry naming the vehicle city, with the date and locality/venue lines`, fitting.some((l) => l.includes(onsiteName)) && fitting.filter((l) => /Bengaluru/.test(l)).length === 1 && fitting.some((l) => /date/i.test(l)) && fitting.some((l) => /locality|venue/i.test(l)), fitting.join(' | '));
    const gajamala = page.locator('#garlands-delivered .shelf-card:has([data-save-id="new-car-rose-gajamala"])');
    await gajamala.locator('[data-add-to-cart]').scrollIntoViewIfNeeded();
    await gajamala.locator('[data-add-to-cart]').tap(); await page.waitForTimeout(400);
    const cart = await page.evaluate(() => JSON.parse(localStorage.getItem('fresh_petals_cart') ?? '[]').map((i) => i.slug));
    check('ready-to-tie New Car Rose Gajamala: added to the basket (delivery), with its WhatsApp enquiry on the card', cart.includes('new-car-rose-gajamala') && (await gajamala.locator('[data-whatsapp-order-link]').innerText()).trim() === 'Enquire on WhatsApp', cart.join(','));
    // A legacy basket that also holds an on-site design: only the deliverable goes in the delivery draft.
    await page.evaluate(() => {
      const items = JSON.parse(localStorage.getItem('fresh_petals_cart') ?? '[]');
      items.push({ id: 'legacy-onsite', slug: 'vehicle-pooja-bonnet-posy', name: 'Vehicle Pooja Bonnet Posy', image: '/images/car-decoration/vehicle-pooja-bonnet-posy.webp', priceLabel: 'Price on WhatsApp', category: 'Car Decoration', quantity: 1 });
      localStorage.setItem('fresh_petals_cart', JSON.stringify(items));
    });
    await page.goto(url('/cart'), { waitUntil: 'networkidle' });
    const fittingButton = page.locator('[data-cart-fitting="legacy-onsite"]');
    const separate = await fittingButton.isVisible();
    await page.locator('[data-customer-name]').fill('Audit fixture');
    await page.locator('[data-customer-phone]').fill('9999999999');
    await page.locator('[data-delivery-date]').fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    await page.locator('[data-delivery-slot]').selectOption({ index: 1 });
    await page.locator('[data-recipient-name]').fill('Fixture recipient');
    await page.locator('[data-recipient-phone]').fill('9999999999');
    await page.locator('[data-delivery-landmark]').fill('Isolated test landmark').catch(() => {});
    const sentBefore = log.drafts.length;
    await page.locator('[data-send-cart-whatsapp]').scrollIntoViewIfNeeded();
    await page.locator('[data-send-cart-whatsapp]').tap(); await page.waitForTimeout(1500);
    const delivery = log.drafts.slice(sentBefore).find((d) => /Gajamala/i.test(d)) ?? '';
    check('mixed legacy basket: the delivery draft holds only the ready-to-tie gajamala; the on-site posy keeps its own fitting button', separate && /New Car Rose Gajamala/.test(delivery) && !/Bonnet Posy/.test(delivery), delivery.split('\n').slice(0, 6).join(' | '));
    const beforeFit = log.drafts.length;
    await fittingButton.tap(); await page.waitForTimeout(1200);
    const fit = log.drafts.slice(beforeFit).join('\n');
    check('mixed legacy basket: the posy is sent as its own fitting enquiry', /Bonnet Posy/.test(fit) && !/Gajamala/.test(fit), fit.split('\n').slice(0, 3).join(' | '));
    check('car journeys: the basket\'s enquiry-log write was intercepted (nothing reached the site)', log.writes >= 1, `${log.writes} intercepted`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} release journey checks passed on ${base}`);
process.exit(failed ? 1 : 0);
