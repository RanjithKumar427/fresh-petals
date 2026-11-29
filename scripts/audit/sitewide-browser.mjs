// Sitewide SEO release (homepage, collections, Bengaluru 2-hour enquiry) in
// a phone-sized browser, for a preview or production URL:
//   node scripts/audit/sitewide-browser.mjs https://onlyfreshpetals.in
// Read-only. WhatsApp and Google Analytics requests are intercepted and
// answered locally: no message and no analytics hit leaves the browser.
// Needs playwright-core and Google Chrome.
import { chromium } from 'playwright-core';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^(https:\/\/|http:\/\/127\.0\.0\.1:\d+$)/.test(base)) throw new Error('Usage: node scripts/audit/sitewide-browser.mjs https://host');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const browser = await chromium.launch({ channel: 'chrome' });
const contexts = [];
async function phone({ width = 390, height = 844, javaScriptEnabled = true, savedCity } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, javaScriptEnabled });
  contexts.push(ctx);
  const log = { drafts: [], analytics: 0 };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(decodeURIComponent(route.request().url().replace(/\+/g, ' '))); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => { log.analytics++; return route.fulfill({ status: 204, body: '' }); });
  if (javaScriptEnabled) {
    await ctx.addInitScript((saved) => {
      window.__events = [];
      Object.defineProperty(window, 'fpTrack', { configurable: true, get: () => (name, params) => window.__events.push({ name, params: params ?? {} }), set: () => {} });
      if (saved) { localStorage.setItem('fresh_petals_destination_city', saved); localStorage.setItem('fresh_petals_destination_confirmed', saved); }
    }, savedCity ?? null);
  }
  return { ctx, log };
}
const inViewport = async (locator, height) => { const box = await locator.boundingBox(); return !!box && box.y >= 0 && box.y + box.height <= height && box.height >= 44; };
const status = async (ctx, path) => (await ctx.request.get(`${base}${path}`)).status();

try {
  // 1. Homepage at 360×640 with JavaScript off: both actions visible and working.
  {
    const { ctx } = await phone({ width: 360, height: 640, javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    const shop = page.locator('[data-home-shop]'), local = page.locator('[data-home-bengaluru]');
    const paths = page.locator('[data-home-paths] a');
    const pathsVisible = (await paths.count()) >= 2 && (await Promise.all((await paths.all()).map((a) => inViewport(a, 640)))).every(Boolean);
    check('home 360×640, no JS: shopping paths, "All collections" and "Check 2-hour delivery in Bengaluru" visible before scrolling',
      pathsVisible && /^All collections/i.test((await shop.textContent())?.trim() ?? '') && /Check 2-hour delivery in Bengaluru/.test((await local.textContent()) ?? '') && (await inViewport(shop, 640)) && (await inViewport(local, 640)));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check('home 360px: one h1, no horizontal overflow, one high-priority image', overflow <= 0 && (await page.locator('main h1').count()) === 1 && (await page.locator('main img[fetchpriority="high"]').count()) === 1, `overflow ${overflow}`);
    await local.tap();
    await page.waitForURL(/\/locations\/bengaluru\/?#two-hour-delivery$/);
    check('home, no JS: Bengaluru action lands at /locations/bengaluru#two-hour-delivery', (await page.locator('#two-hour-delivery').count()) === 1, page.url().replace(base, ''));
    await page.goto(`${base}/`);
    await shop.tap();
    await page.waitForURL(/\/collections\/?$/);
    check('home, no JS: shop action opens /collections', (await page.locator('main a[href="/categories/bouquets"]').count()) >= 1);
  }

  // 2. Homepage with JavaScript: hero image, featured bouquets, collection links, basket and search.
  {
    const { ctx, log } = await phone();
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const hero = page.locator('[data-home-hero-image]');
    const heroOk = await hero.evaluate((img) => img.complete && img.naturalWidth > 0).catch(() => false);
    check('home: hero photograph loads, and links to the bouquets it represents', heroOk && (await page.locator('a[data-home-hero-link][href="/categories/bouquets"] [data-home-hero-image]').count()) === 1);
    const featured = await page.$$eval('[data-featured-bouquet] a[href^="/products/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
    const featuredStatus = await Promise.all(featured.map((href) => status(ctx, href)));
    check('home: featured bouquet photo and name links open their product pages', featured.length >= 1 && featuredStatus.every((code) => code === 200), `${featured.length} designs: ${featured.join(' ')}`);
    const collections = await page.$$eval('[data-home-paths] a, [data-home-plan] a, [data-home-services] a', (as) => as.map((a) => a.getAttribute('href')));
    // Garlands are linked only while the garland range is public (its sitemap lists designs).
    const garlandsPublic = /\/products\//.test(await (await ctx.request.get(`${base}/sitemap-garlands.xml`)).text());
    const expected = ['/categories/bouquets', ...(garlandsPublic ? ['/categories/garlands'] : []), '/categories/pooja-flowers', '/categories/car-decoration', '/categories/corporate-floral-gifting', '/categories/subscriptions'];
    const codes = await Promise.all(collections.map((href) => status(ctx, href)));
    check('home: direct links to the public ranges, each 200', expected.every((href) => collections.includes(href)) && collections.includes('/categories/garlands') === garlandsPublic && codes.every((code) => code === 200), `garlands public: ${garlandsPublic} | ${collections.join(' ')}`);
    const basket = page.locator('header a[href="/cart"], header [data-cart-link], header a[aria-label*="asket"]').first();
    check('home: basket and search reachable', (await basket.count()) === 1 && (await status(ctx, '/cart')) === 200 && (await page.locator('header a[href="/search"]').isVisible()) && (await status(ctx, '/search')) === 200);
    check('home: no script errors, analytics intercepted', errors.length === 0, `${errors.join(' | ')} | analytics requests answered locally: ${log.analytics}`);
  }

  // 3. Bengaluru: metadata, copy and the 2-hour WhatsApp draft.
  {
    const { ctx, log } = await phone();
    const page = await ctx.newPage();
    await page.goto(`${base}/locations/bengaluru#two-hour-delivery`, { waitUntil: 'networkidle' });
    const title = await page.title();
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    const section = page.locator('#two-hour-delivery');
    const copy = (await section.textContent()) ?? '';
    check('Bengaluru: title and description offer 2-hour delivery as an enquiry', /2-Hour/i.test(title) && /2-hour flower delivery for eligible orders/i.test(description ?? '') && /confirmed on WhatsApp/i.test(description ?? ''), `${title} | ${description}`);
    check('Bengaluru: section says ask, eligible orders, timing and charge confirmed on WhatsApp', /Ask about 2-hour delivery for eligible orders/.test(copy) && /confirm the timing and delivery charge on WhatsApp before you pay/.test(copy) && (await section.isVisible()));
    await section.locator('a', { hasText: 'Check 2-hour availability on WhatsApp' }).tap();
    await page.waitForTimeout(1500);
    const draft = log.drafts.at(-1) ?? '';
    check('Bengaluru: 2-hour draft asks for product, locality or pincode and when needed (intercepted, unsent)',
      /2-hour flower delivery available/.test(draft) && /Recipient city: Bengaluru/.test(draft) && /Flower or product: /.test(draft) && /Delivery locality or pincode: /.test(draft) && /Needed by: /.test(draft), draft.replace(/^https:\/\/[^?]+\?text=/, '').replace(/\n/g, ' | '));
    for (const path of ['/shipping', '/faqs']) {
      const text = await (await ctx.request.get(`${base}${path}`)).text();
      check(`${path}: 2-hour delivery in Bengaluru for eligible orders, confirmed before you pay or accept`, /2-hour flower delivery/i.test(text) && /eligible orders/.test(text) && /(confirm timing and charges before you pay|confirm availability and timing before accepting)/.test(text));
    }
  }

  // 4. Scope: another city hub has no 2-hour option; the product enquiry gate still works.
  {
    const { ctx, log } = await phone();
    const page = await ctx.newPage();
    await page.goto(`${base}/locations/hyderabad`, { waitUntil: 'networkidle' });
    const body = (await page.locator('main').textContent()) ?? '';
    check('Hyderabad hub: no 2-hour section, title or claim', (await page.locator('#two-hour-delivery').count()) === 0 && !/2-hour/i.test(body) && !/2-hour/i.test(await page.title()));
    const product = await ctx.newPage();
    await product.goto(`${base}/products/red-affair`, { waitUntil: 'networkidle' });
    await product.locator('[data-simple-whatsapp]').tap();
    await product.waitForTimeout(800);
    const blocked = log.drafts.length === 0 && (await product.evaluate(() => window.__events.filter((event) => event.name === 'whatsapp_enquiry_click').length)) === 0;
    await product.locator('#recipient-city [data-destination-select]').first().selectOption('bengaluru');
    await product.locator('[data-simple-whatsapp]').tap();
    await product.waitForTimeout(1500);
    const draft = log.drafts.at(-1) ?? '';
    check('product enquiry: blocked without a city, then the normal draft with the chosen city (no 2-hour text)', blocked && /Red Affair/.test(draft) && /Recipient city: Bengaluru/.test(draft) && !/2-hour/i.test(draft), draft.replace(/^https:\/\/[^?]+\?text=/, '').replace(/\n/g, ' | ').slice(0, 260));
  }
} finally {
  await Promise.all(contexts.map((ctx) => ctx.close().catch(() => {})));
  await browser.close();
}

const failed = results.filter((result) => !result.ok);
console.log(`${results.length - failed.length}/${results.length} sitewide checks passed on ${base}`);
process.exit(failed.length ? 1 : 0);
