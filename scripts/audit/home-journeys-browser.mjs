// Homepage journeys in a phone-sized browser (390×844, touch), against a
// preview, production or local static build:
//   node scripts/audit/home-journeys-browser.mjs <base-url> [--decoration published|unpublished]
// Read-only. Every WhatsApp and Google Analytics request is intercepted and
// answered locally, so no message and no analytics event leaves the browser;
// the enquiry event the page would send is read from window.fpTrack instead.
// Covers: the photo links, hero slides and primary links with JavaScript off;
// home → bouquet → quick quote (blocked without a city, then the unsent draft
// after choosing one); home → garland; search; basket; home → Bengaluru
// 2-hour details; keyboard focus, carousel controls, tab order and stable
// height; swipe, the independently scrolling photo row and the city selector
// at 320px. Needs playwright-core and Google Chrome.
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
    const hrefs = await page.$$eval('[data-home-photo-link], [data-hero-action], [data-home-bengaluru], [data-home-occasions] a, [data-home-all-occasions], [data-featured-bouquet] a, [data-featured-garland] a', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
    const codes = await Promise.all(hrefs.map(async (href) => [href, (await ctx.request.get(`${base}${href.split('#')[0]}`)).status()]));
    const bad = codes.filter(([, code]) => code !== 200);
    check('no JS: every primary homepage link returns 200', hrefs.length >= 12 && bad.length === 0, `${hrefs.length} links${bad.length ? ` | ${JSON.stringify(bad)}` : ''}`);
    const nav = await page.$$eval('[data-home-photo-link]', (as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
    const expected = [['Bouquets', '/categories/bouquets'], ['Birthday', '/occasions/birthday'], ['Anniversary', '/occasions/anniversary'], ['Wedding Garlands', '/categories/garlands'], ['Pooja Flowers', '/categories/pooja-flowers'], ['Car Decoration', '/categories/car-decoration'], ['Corporate Gifting', '/categories/corporate-floral-gifting'], ['Subscriptions', '/categories/subscriptions']];
    check('no JS: the eight photo links, in order, each photo and label one link', JSON.stringify(nav) === JSON.stringify(expected), nav.map((n) => n.join(' → ')).join(' | '));
    const shown = await page.$$eval('[data-hero-slide]', (els) => els.map((el) => [el.getAttribute('data-hero-slide'), getComputedStyle(el).display !== 'none']));
    check('no JS: the hero opens on slide 1 only', shown[0]?.[1] === true && shown.slice(1).every(([, visible]) => !visible), JSON.stringify(shown));
    const actions = await page.$$eval('[data-hero-slide]', (els) => els.map((el) => [el.querySelector('h1, h2')?.textContent.trim(), el.querySelector('[data-hero-action]')?.textContent.trim(), el.querySelector('[data-hero-action]')?.getAttribute('href')]));
    check('slides: headlines, actions and destinations', JSON.stringify(actions) === JSON.stringify([
      ['Fresh flowers, beautifully wrapped.', 'Shop bouquets', '/categories/bouquets'],
      ['Garlands for the wedding day.', 'Explore wedding garlands', '/categories/garlands'],
      ['Fresh flowers for your pooja.', 'Shop pooja flowers', '/categories/pooja-flowers'],
      ['Flowers for your new car.', 'Explore car decoration', '/categories/car-decoration'],
    ]), JSON.stringify(actions));
    const h1 = await page.$$eval('main h1', (els) => els.map((el) => el.textContent.trim()));
    check('one H1, on slide 1', h1.length === 1 && h1[0] === 'Fresh flowers, beautifully wrapped.', h1.join(' | '));
    const city = await page.locator('[data-header-city]:visible').first().getAttribute('href');
    check('no JS: the city control is a link to the city list', city === '/locations', city ?? '');
    if (decorationArg) {
      const decor = await page.$$eval('a[href="/categories/events"]', (as) => as.length);
      check(`no JS: no Fresh Flower Decoration shortcut on the homepage (décor ${decorationArg}); it stays in All collections`, decor === 0, String(decor));
    }
    const header = await page.$$eval('header a[href="/search"], header a[href="/cart"], header [data-mobile-menu-open]', (els) => els.map((el) => el.getAttribute('href') ?? 'menu'));
    check('no JS: header search, basket and menu present', ['/search', '/cart', 'menu'].every((x) => header.includes(x)), header.join(' | '));
    await page.locator('[data-home-photo-link][href="/categories/bouquets"]').click();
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
      check('home: garland grid hidden while no garland is public', (await page.locator('[data-home-photo-link][href="/categories/garlands"]').count()) === 0);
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
    check('home: 2-hour link carries the eligible-orders qualifier', /Check 2-hour delivery in Bengaluru/.test(await express.innerText()) && /Eligible orders\. Timing confirmed on WhatsApp\./.test(await express.locator('xpath=..').innerText()));
    await express.tap();
    await page.waitForURL(/\/locations\/bengaluru\/?#two-hour-delivery$/);
    check('home → Bengaluru: lands on the 2-hour details', await page.locator('#two-hour-delivery').isVisible());
    await ctx.close();
  }

  // 4. Keyboard: photo links take visible focus; carousel controls work from the keyboard.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com|wa\.me)\//, (route) => route.fulfill({ status: 204, body: '' }));
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    let found = null;
    for (let i = 0; i < 40 && !found; i++) {
      await page.keyboard.press('Tab');
      found = await page.evaluate(() => { const el = document.activeElement; return el?.matches('[data-home-photo-link]') ? { href: el.getAttribute('href'), outline: getComputedStyle(el).outlineStyle, width: parseFloat(getComputedStyle(el).outlineWidth) } : null; });
    }
    check('keyboard: first photo link receives a visible focus ring', found && found.outline !== 'none' && found.width >= 2, JSON.stringify(found));
    const active = () => page.$$eval('[data-hero-slide]', (els) => els.findIndex((el) => !el.hidden));
    const height = () => page.$eval('[data-hero-viewport]', (el) => el.getBoundingClientRect().height);
    const h0 = await height();
    // Tab order: slide 1's links, then the controls; hidden slides' links are skipped.
    const order = [];
    await page.locator('[data-home-photo-link]').last().focus();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      order.push(await page.evaluate(() => document.activeElement?.getAttribute('href') ?? document.activeElement?.getAttribute('aria-label') ?? ''));
    }
    check('keyboard: slide 1 links, then previous, the four selectors and next', JSON.stringify(order.slice(0, 7)) === JSON.stringify(['/categories/bouquets', '/locations/bengaluru#two-hour-delivery', 'Previous slide', 'Show slide 1: Bouquets', 'Show slide 2: Wedding garlands', 'Show slide 3: Pooja flowers', 'Show slide 4: Car decoration']), order.join(' | '));
    await page.locator('[data-hero-next]').focus();
    await page.keyboard.press('Enter');
    const afterNext = await active();
    await page.keyboard.press('ArrowRight');
    const afterArrow = await active();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    const wrapped = await active();
    check('keyboard: next, arrow keys and wrap-around change the slide', afterNext === 1 && afterArrow === 2 && wrapped === 3, `${afterNext} ${afterArrow} ${wrapped}`);
    await page.locator('[data-hero-dot="1"]').click();
    const dotState = await page.$$eval('[data-hero-dot]', (els) => els.map((el) => el.getAttribute('aria-current')));
    const tabbable = await page.$$eval('[data-hero-slide]', (els) => els.map((el) => !el.hidden && el.querySelectorAll('a').length));
    check('selectors: slide 2 shown and marked current; other slides\' links out of the tab order', (await active()) === 1 && JSON.stringify(dotState) === JSON.stringify([null, 'true', null, null]) && tabbable.filter(Boolean).length === 1, JSON.stringify(dotState));
    const heights = [];
    for (let i = 0; i < 4; i++) { await page.locator(`[data-hero-dot="${i}"]`).click(); heights.push(await height()); }
    check('hero height is the same on every slide', heights.every((h) => Math.abs(h - h0) < 0.5), heights.join(', '));
    const loaded = await page.$$eval('[data-hero-slide] img', (imgs) => imgs.map((img) => img.complete && img.naturalWidth > 0));
    check('every slide photograph loads when shown', loaded.every(Boolean), JSON.stringify(loaded));
    await ctx.close();
  }

  // 5. Phone: swipe, the photo row scrolls on its own, and the city selector.
  {
    const { ctx } = await phone({ width: 320, height: 640 });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const active = () => page.$$eval('[data-hero-slide]', (els) => els.findIndex((el) => !el.hidden));
    const swipe = (from, to) => page.$eval('[data-hero-viewport]', (el, [a, b]) => {
      const y = el.getBoundingClientRect().top + 200;
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', clientX: a, clientY: y, bubbles: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', clientX: b, clientY: y + 6, bubbles: true }));
    }, [from, to]);
    await swipe(260, 60);
    const left = await active();
    await swipe(60, 260);
    check('swipe: left shows the next slide, right the previous', left === 1 && (await active()) === 0, `${left}`);
    const row = await page.$eval('[data-home-photo-nav] ul', (ul) => {
      const before = window.scrollX;
      ul.scrollLeft = 200;
      return { scrolls: ul.scrollWidth > ul.clientWidth, moved: ul.scrollLeft > 0, page: document.documentElement.scrollWidth - window.innerWidth, pageX: window.scrollX - before };
    });
    check('photo row scrolls on its own, no page overflow at 320px', row.scrolls && row.moved && row.page === 0 && row.pageX === 0, JSON.stringify(row));
    const partial = await page.$$eval('[data-home-photo-link]', (as) => as.some((a) => { const r = a.getBoundingClientRect(); return r.left < window.innerWidth && r.right > window.innerWidth; }));
    const labels = await page.$$eval('.pnav__label', (els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
    check('photo row: a partial next tile as a scroll cue; labels at least 12px', partial && labels.every((size) => size >= 12), `${labels.join(',')}`);
    const label = page.locator('[data-header-city]:visible [data-header-city-label]').first();
    const before = (await label.innerText()).trim();
    await page.locator('[data-header-city]:visible').first().tap();
    const dialogOpen = await page.locator('[data-city-picker]').evaluate((d) => d.open);
    await page.locator('[data-city-picker] [data-destination-select]').selectOption('chennai');
    await page.locator('[data-city-picker] .city-picker__done').tap();
    const after = (await label.innerText()).trim();
    await page.reload({ waitUntil: 'networkidle' });
    const reloaded = (await page.locator('[data-header-city]:visible [data-header-city-label]').first().innerText()).trim();
    check('city selector: opens, saves the choice and the label shows it after reload', before === 'Choose city' && dialogOpen && after === 'Chennai' && reloaded === 'Chennai', `${before} → ${after} → ${reloaded}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} homepage journey checks passed on ${base}`);
if (failed.length) process.exit(1);
