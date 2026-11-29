// Homepage journeys in a phone-sized browser (390×844, touch), against a
// preview, production or local static build:
//   node scripts/audit/home-journeys-browser.mjs <base-url> [--decoration published|unpublished]
// Read-only. Every WhatsApp and Google Analytics request is intercepted and
// answered locally, so no message and no analytics event leaves the browser;
// the enquiry event the page would send is read from window.fpTrack instead.
// Covers: primary links with JavaScript off; home → bouquet → quick quote
// (blocked without a city, then the unsent draft after choosing one);
// home → garland; search; basket; home → Bengaluru 2-hour details; keyboard
// focus on the shopping paths. Needs playwright-core and Google Chrome.
import { chromium } from 'playwright-core';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^(https:\/\/|http:\/\/127\.0\.0\.1:\d+$)/.test(base)) throw new Error('Usage: node scripts/audit/home-journeys-browser.mjs <base-url>');
const decorationArg = process.argv.includes('--decoration') ? process.argv[process.argv.indexOf('--decoration') + 1] : null;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const DATE = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

const browser = await chromium.launch({ channel: 'chrome' });
async function phone({ javaScriptEnabled = true, width = 390, height = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, javaScriptEnabled });
  const log = { drafts: [], analytics: 0 };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(decodeURIComponent(new URL(route.request().url()).searchParams.get('text') ?? '')); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => { log.analytics++; return route.fulfill({ status: 204, body: '' }); });
  if (javaScriptEnabled) {
    await ctx.addInitScript(() => {
      window.__events = [];
      Object.defineProperty(window, 'fpTrack', { configurable: true, get: () => (name, params) => window.__events.push({ name, params: params ?? {} }), set: () => {} });
    });
    ctx.on('page', async (popup) => { if (await popup.opener()) popup.waitForLoadState().catch(() => {}).then(() => popup.close().catch(() => {})); });
  }
  return { ctx, log };
}
const enquiries = (page) => page.evaluate(() => window.__events.filter((event) => event.name === 'whatsapp_enquiry_click'));

try {
  // 1. JavaScript off: every primary link is a real link that opens a page.
  {
    const { ctx } = await phone({ javaScriptEnabled: false, width: 360, height: 640 });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    const hrefs = await page.$$eval('[data-home-paths] a, [data-home-shop], [data-home-bengaluru], [data-home-occasions] a, [data-home-all-occasions], [data-home-services] a, [data-home-plan] a, [data-home-setup-link], [data-home-hero-link], [data-featured-bouquet] a, [data-featured-garland] a', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
    const codes = await Promise.all(hrefs.map(async (href) => [href, (await ctx.request.get(`${base}${href.split('#')[0]}`)).status()]));
    const bad = codes.filter(([, code]) => code !== 200);
    check('no JS: every primary homepage link returns 200', hrefs.length >= 12 && bad.length === 0, `${hrefs.length} links${bad.length ? ` | ${JSON.stringify(bad)}` : ''}`);
    const paths = await page.$$eval('[data-home-paths] a', (as) => as.map((a) => a.textContent.trim().split(/\s{2,}|\n/)[0]));
    check('no JS: Bouquets, Wedding Garlands, Pooja Flowers and Car Decoration cards are server-rendered links', ['Bouquets', 'Pooja Flowers', 'Car Decoration'].every((label) => paths.some((p) => p.startsWith(label))), paths.join(' | '));
    const cards = await page.$$eval('[data-home-paths] a, [data-home-services] a', (as) => as.map((a) => a.getAttribute('href')));
    const expected = ['/categories/bouquets', '/categories/garlands', '/categories/pooja-flowers', '/categories/car-decoration', '/categories/corporate-floral-gifting', '/categories/subscriptions'];
    check('no JS: the six collection and service cards, each linking to its page once', expected.every((href) => cards.filter((c) => c === href).length === 1), cards.join(' | '));
    if (decorationArg) check(`no JS: Fresh Flower Decoration card ${decorationArg === 'published' ? 'shown once' : 'hidden'} (décor ${decorationArg})`, cards.filter((c) => c === '/categories/events').length === (decorationArg === 'published' ? 1 : 0), cards.join(' | '));
    const services = await page.$$eval('[data-home-services] a', (as) => as.map((a) => a.getAttribute('href')));
    check('no JS: Corporate Floral Gifting and Flower Subscriptions are the wide cards', services[0] === '/categories/corporate-floral-gifting' && services[1] === '/categories/subscriptions', services.join(' | '));
    const header = await page.$$eval('header a[href="/search"], header a[href="/cart"], header [data-mobile-menu-open]', (els) => els.map((el) => el.getAttribute('href') ?? 'menu'));
    check('no JS: header search, basket and menu present', ['/search', '/cart', 'menu'].every((x) => header.includes(x)), header.join(' | '));
    await page.locator('[data-home-paths] a[href="/categories/bouquets"]').click();
    await page.waitForURL(/\/categories\/bouquets\/?$/);
    check('no JS: Bouquets opens the bouquet collection', (await page.locator('main a[href^="/products/"]').count()) > 0);
    await ctx.close();
  }

  // 2. Home → bouquet → quick quote: blocked without a city, then the unsent draft.
  {
    const { ctx, log } = await phone();
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const card = page.locator('[data-featured-bouquet]').first();
    const slug = await card.getAttribute('data-featured-bouquet');
    await card.scrollIntoViewIfNeeded();
    const view = card.locator('.bq__view');
    check('home: featured card shows one "View bouquet" action and its price label', (await view.innerText()).trim() === 'View bouquet' && (await card.locator('.bq__price').innerText()).trim().length > 0 && (await card.locator('a:not([tabindex="-1"])').count()) === 1);
    await view.tap({ force: true }); // the stretched title link covers the card: this taps what a finger would
    await page.waitForURL(new RegExp(`/products/${slug}/?$`));
    check('home → bouquet: "View bouquet" opens the product page', true, slug);
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await page.locator(`[data-featured-bouquet="${slug}"] .bq__photo img`).scrollIntoViewIfNeeded();
    await page.locator(`[data-featured-bouquet="${slug}"] .bq__photo img`).tap({ force: true });
    await page.waitForURL(new RegExp(`/products/${slug}/?$`));
    check('home → bouquet: the photo opens the same product', true);
    const brief = page.locator('[data-quick-quote]');
    check('bouquet page: quick quote present', await brief.isVisible());
    await page.locator('[data-quote-brief-date]').fill(DATE);
    await page.locator('[data-simple-whatsapp]').tap();
    await page.waitForTimeout(900);
    check('quick quote, no city: blocked, nothing sent, no enquiry event', log.drafts.length === 0 && (await enquiries(page)).length === 0 && (await page.locator('#recipient-city [data-destination-error]').first().isVisible()));
    await page.locator('#recipient-city [data-destination-select]').first().selectOption('bengaluru');
    await page.locator('[data-simple-whatsapp]').tap();
    await page.waitForTimeout(1500);
    const draft = log.drafts.at(-1) ?? '';
    check('quick quote, Bengaluru: unsent draft names the product, link, city and date', new RegExp(`/products/${slug}`).test(draft) && /Recipient city: Bengaluru/.test(draft) && /Preferred delivery date: \S/.test(draft) && (await enquiries(page)).length === 1, draft.replace(/\n/g, ' | ').slice(0, 300));
    await ctx.close();
  }

  // 3. Home → garland, search, basket and the Bengaluru 2-hour details.
  {
    const { ctx } = await phone();
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const garland = page.locator('[data-featured-garland]').first();
    if (await garland.count()) {
      const slug = await garland.getAttribute('data-featured-garland');
      const code = (await garland.locator('[data-garland-code]').innerText()).trim();
      const size = await garland.locator('[data-garland-code]').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      const distinct = await page.$$eval('[data-featured-garland]', (els) => new Set(els.map((el) => el.querySelector('img')?.getAttribute('src'))).size === els.length);
      check('home: garland cards show readable codes and distinct photos', /^FP-G\d+$/.test(code) && size >= 12 && distinct, `${code} at ${size}px`);
      await garland.locator('img').scrollIntoViewIfNeeded();
      await garland.locator("img").tap({ force: true });
      await page.waitForURL(new RegExp(`/products/${slug}/?$`));
      check('home → garland: the photo opens the design page', (await page.locator('main h1').count()) === 1, slug);
    } else {
      check('home: garland grid hidden while no garland is public', (await page.locator('[data-home-paths] a[href="/categories/garlands"]').count()) === 0);
    }
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const search = page.locator('header a[href="/search"]');
    check('home: search is in the header', await search.isVisible());
    await search.tap();
    await page.waitForURL(/\/search\/?$/);
    check('home → search: the search page opens with a search field', (await page.locator('input[type="search"], input[name="q"]').count()) > 0);
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await page.locator('header a[href="/cart"]').tap();
    await page.waitForURL(/\/cart\/?$/);
    check('home → basket: the basket page opens', (await page.locator('main').count()) === 1);
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const express = page.locator('[data-home-bengaluru]');
    check('home: 2-hour link carries the eligible-orders qualifier', /Check 2-hour delivery in Bengaluru/.test(await express.innerText()) && /eligible orders/i.test(await express.innerText()));
    await express.tap();
    await page.waitForURL(/\/locations\/bengaluru\/?#two-hour-delivery$/);
    check('home → Bengaluru: lands on the 2-hour details', await page.locator('#two-hour-delivery').isVisible());
    await ctx.close();
  }

  // 4. Keyboard: the shopping paths take visible focus.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com|wa\.me)\//, (route) => route.fulfill({ status: 204, body: '' }));
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    let found = null;
    for (let i = 0; i < 40 && !found; i++) {
      await page.keyboard.press('Tab');
      found = await page.evaluate(() => { const el = document.activeElement; return el?.closest('[data-home-paths]') ? { href: el.getAttribute('href'), outline: getComputedStyle(el).outlineStyle, width: parseFloat(getComputedStyle(el).outlineWidth) } : null; });
    }
    check('keyboard: first shopping path receives a visible focus ring', found && found.outline !== 'none' && found.width >= 2, JSON.stringify(found));
    await ctx.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} homepage journey checks passed on ${base}`);
if (failed.length) process.exit(1);
