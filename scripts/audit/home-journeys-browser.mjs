// Homepage journeys in a phone-sized browser (390×844, touch), against a
// preview, production or local static build:
//   node scripts/audit/home-journeys-browser.mjs <base-url> [--decoration published|unpublished]
// Read-only. Every WhatsApp and Google Analytics request is intercepted and
// answered locally, so no message and no analytics event leaves the browser;
// the enquiry event the page would send is read from window.fpTrack instead.
// Covers: the photo links, hero slides, recipient-city control, coverage
// line, specialist links, FAQ and footer routes with JavaScript off;
// garland codes and counts; the basket action (browse / review); the
// on-site car enquiry (decoration date, locality or venue); the last photo
// tile by touch and keyboard;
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
  // The basket's enquiry log (POST /api/inquiries) is answered here: no inquiry row is written.
  await ctx.route((url) => url.pathname === '/api/inquiries', (route) => { log.inquiries = (log.inquiries ?? 0) + 1; return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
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
    const cityText = (await page.locator('[data-header-city]:visible').first().innerText()).replace(/\s+/g, ' ').trim();
    check('no JS: "Recipient city" control is a link to the city list', city === '/locations' && /^Recipient city:? Choose city/.test(cityText), `${city} | ${cityText}`);
    const coverage = await page.$$eval('[data-home-coverage]', (els) => els.map((el) => el.textContent.replace(/\s+/g, ' ').trim()));
    const coverageAll = await page.evaluate(() => (document.querySelector('main').textContent.match(/service cities/g) ?? []).length);
    check('no JS: coverage stated once under the hero, apart from the 2-hour offer', coverage.length === 1 && /\d+ service cities across India/.test(coverage[0]) && /confirmed on WhatsApp/.test(coverage[0]) && !/2-hour/.test(coverage[0]) && coverageAll === 1, coverage[0]);
    const more = await page.$$eval('[data-home-more-link]', (as) => as.map((a) => [a.querySelector('.more__name').textContent.replace(/→/, '').trim(), a.getAttribute('href')]));
    const moreCodes = await Promise.all(more.map(async ([, href]) => (await ctx.request.get(`${base}${href}`)).status()));
    const moreExpected = ['Pooja Flowers', 'Car Decoration', 'Corporate Gifting', 'Flower Subscriptions'];
    check('no JS: "More from Fresh Petals" explains the specialist pages, each 200', moreExpected.every((title) => more.some(([t]) => t === title)) && moreCodes.every((code) => code === 200), more.map((m) => m.join(' → ')).join(' | '));
    const faq = await page.$eval('#ordering details:has(summary:text-matches("today", "i")) a', (a) => [a.getAttribute('href'), a.textContent.trim()]).catch(() => null);
    check('FAQ "today" links to the qualified Bengaluru 2-hour offer', faq?.[0] === '/locations/bengaluru#two-hour-delivery' && /eligible/i.test(faq?.[1] ?? ''), JSON.stringify(faq));
    const footer = await page.$$eval('footer a', (as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
    check('footer: "Browse flower designs" and "Browse collections"', footer.some(([t, h]) => t === 'Browse flower designs' && h === '/categories/all-flowers') && footer.some(([t, h]) => t === 'Browse collections' && h === '/collections'));
    const basketAction = await page.$eval('[data-journey-basket]', (a) => [a.textContent.trim(), a.getAttribute('href')]);
    check('no JS: ordering section offers a browse action', basketAction[0] === 'Browse collections' && basketAction[1] === '/collections', basketAction.join(' → '));
    if (decorationArg) {
      const decor = await page.$$eval('main a[href="/categories/events"]', (as) => as.map((a) => a.hasAttribute('data-home-more-link')));
      check(`no JS: Fresh Flower Decoration ${decorationArg === 'published' ? 'listed once, under More from Fresh Petals' : 'not linked'} (décor ${decorationArg})`, decorationArg === 'published' ? decor.length === 1 && decor[0] : decor.length === 0, JSON.stringify(decor));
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
      const cards = await page.$$eval('[data-featured-garland]', (els) => els.map((el) => [el.getAttribute('data-featured-garland'), el.querySelector('[data-garland-code]').textContent.trim()]));
      const pages = await Promise.all(cards.map(async ([slug]) => (await ctx.request.get(`${base}/products/${slug}`)).text()));
      const codesMatch = cards.every(([, cardCode], i) => new RegExp(`>${cardCode}<`).test(pages[i]));
      const seeAll = (await page.locator('[data-all-garlands-link]').innerText()).match(/\d+/)?.[0];
      // The garland sitemap lists every public design (the garland page also links a generic event-garlands enquiry).
      const sitemap = await (await ctx.request.get(`${base}/sitemap-garlands.xml`)).text();
      const listed = new Set([...sitemap.matchAll(/\/products\/([^<"#?]+)/g)].map((m) => m[1])).size;
      const listing = await (await ctx.request.get(`${base}/categories/garlands`)).text();
      const onList = cards.every(([slug]) => listing.includes(`/products/${slug}`));
      check('home: garland codes match their design pages; cards are on the garland list; "See all" count matches the public designs', codesMatch && onList && Number(seeAll) === listed, `${cards.map((c) => c[1]).join(' ')} | see all ${seeAll}, public designs ${listed}`);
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
    const featuredSlug = await page.locator('[data-featured-bouquet]').first().getAttribute('data-featured-bouquet');
    const browse = await page.$eval('[data-journey-basket]', (a) => [a.textContent.trim(), a.getAttribute('href')]);
    await page.goto(`${base}/products/${featuredSlug}`, { waitUntil: 'networkidle' });
    await page.locator('[data-simple-add-to-cart]').tap();
    await page.waitForTimeout(500);
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const review = await page.$eval('[data-journey-basket]', (a) => [a.textContent.trim(), a.getAttribute('href')]);
    check('ordering section: browse with an empty basket, review once it holds a design', browse[0] === 'Browse collections' && browse[1] === '/collections' && /^Review your basket \(1\)$/.test(review[0]) && review[1] === '/cart', `${browse.join(' → ')} | ${review.join(' → ')}`);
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
    const loaded = [];
    for (let i = 0; i < 4; i++) {
      await page.locator(`[data-hero-dot="${i}"]`).click();
      heights.push(await height());
      // Shown slide's photograph: loaded (allowing the network up to 10 s on a remote preview).
      loaded.push(await page.waitForFunction((n) => { const img = document.querySelectorAll('[data-hero-slide]')[n]?.querySelector('img'); return !img || (img.complete && img.naturalWidth > 0); }, i, { timeout: 10000 }).then(() => true, () => false));
    }
    check('hero height is the same on every slide', heights.every((h) => Math.abs(h - h0) < 0.5), heights.join(', '));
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
    // The last tile: reachable by touch (swipe the row to its end, then tap) and by keyboard.
    const lastHref = await page.locator('[data-home-photo-link]').last().getAttribute('href');
    await page.$eval('[data-home-photo-nav] ul', (ul) => ul.scrollTo({ left: ul.scrollWidth, behavior: 'instant' }));
    const lastBox = await page.locator('[data-home-photo-link]').last().boundingBox();
    const lastShown = lastBox && lastBox.x >= 0 && lastBox.x + lastBox.width <= 320;
    await page.touchscreen.tap(lastBox.x + lastBox.width / 2, lastBox.y + lastBox.height / 2);
    await page.waitForURL(new RegExp(`${lastHref}/?$`));
    check('photo row: the last tile scrolls fully into view and opens by touch', lastShown, `${lastHref} at x ${Math.round(lastBox.x)}–${Math.round(lastBox.x + lastBox.width)}`);
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await page.locator('[data-home-photo-link]').nth(-2).focus();
    await page.keyboard.press('Tab');
    const keyed = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), left: Math.round(r.left), right: Math.round(r.right) }; });
    check('photo row: Tab reaches the last tile and scrolls it into view', keyed.href === lastHref && keyed.left >= 0 && keyed.right <= 320, JSON.stringify(keyed));
    await page.keyboard.press('Enter');
    await page.waitForURL(new RegExp(`${lastHref}/?$`));
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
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
  // 6. Car Decoration: on-site designs have one fitting enquiry (city required;
  //    date and locality or venue optional); ready-to-tie designs keep the
  //    basket and the delivery enquiry; a basket saved earlier with an
  //    on-site design keeps it, with its own fitting enquiry.
  {
    const onSite = 'gerbera-rose-ribbon-car-decoration';
    const delivered = 'new-car-rose-gajamala';
    const { ctx, log } = await phone();
    const page = await ctx.newPage();
    if ((await ctx.request.get(`${base}/products/${onSite}`)).status() === 200) {
      await page.goto(`${base}/products/${onSite}`, { waitUntil: 'networkidle' });
      const ui = {
        label: (await page.locator('[data-simple-whatsapp]').innerText()).trim(),
        basket: await page.locator('[data-simple-add-to-cart], [data-delivery-details-panel]').count(),
        fields: await page.$$eval('[data-quick-quote] label', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim())),
      };
      check('on-site product: one fitting enquiry, no basket or delivery panel', /^Request a fitting quote on WhatsApp$/i.test(ui.label) && ui.basket === 0 && /Decoration date \(optional\)/.test(ui.fields[0] ?? '') && /Locality or venue \(optional\)/.test(ui.fields[1] ?? ''), JSON.stringify(ui));
      await page.locator('[data-simple-whatsapp]').tap();
      await page.waitForTimeout(900);
      check('fitting enquiry, no city: blocked, nothing sent, no enquiry event', log.drafts.length === 0 && (await enquiries(page)).length === 0 && (await page.locator('#recipient-city [data-destination-error]').first().isVisible()));
      await page.locator('#recipient-city [data-destination-select]').first().selectOption('bengaluru');
      await page.locator('[data-quote-brief-date]').fill(DATE);
      await page.locator('[data-quote-brief-area]').fill('Indiranagar');
      await page.locator('[data-simple-whatsapp]').tap();
      await page.waitForTimeout(1500);
      const draft = log.drafts.at(-1) ?? '';
      check('fitting enquiry, Bengaluru: draft names the design, city, decoration date and locality; nothing about delivery', /fitted to my vehicle on site/.test(draft) && new RegExp(`/products/${onSite}`).test(draft) && /Recipient city: Bengaluru/.test(draft) && /Decoration date: \w{3} \d+ \w{3} \d{4}/.test(draft) && /Locality or venue: Indiranagar/.test(draft) && !/deliver/i.test(draft) && (await enquiries(page)).length === 1, draft.replace(/\n/g, ' | ').slice(0, 320));
      // Collection: the on-site card has the fitting enquiry and no basket button; ready-to-tie cards keep both.
      await page.goto(`${base}/categories/car-decoration`, { waitUntil: 'networkidle' });
      const cards = await page.$$eval('article', (articles) => articles.map((a) => ({ slug: a.querySelector('[data-journey-link]')?.getAttribute('href')?.split('/').pop(), basket: a.querySelectorAll('[data-add-to-cart]').length, enquiry: a.querySelector('[data-product-enquiry]')?.textContent.trim(), text: a.querySelector('[data-product-enquiry]')?.getAttribute('data-enquiry-text') ?? '' })).filter((c) => c.slug));
      const site = cards.find((c) => c.slug === onSite);
      const tie = cards.find((c) => c.slug === delivered);
      check('collection: on-site card routes to the fitting enquiry; ready-to-tie card keeps the basket', site && site.basket === 0 && /fitting quote/i.test(site.enquiry) && /fitted to my vehicle on site/.test(site.text) && tie && tie.basket === 1 && /Enquire on WhatsApp/i.test(tie.enquiry), JSON.stringify({ site, tie }));
      // Ready-to-tie: the existing basket and delivery enquiry.
      await page.goto(`${base}/products/${delivered}`, { waitUntil: 'networkidle' });
      const hasBasket = await page.locator('[data-simple-add-to-cart]').count();
      await page.locator('[data-simple-add-to-cart]').tap();
      await page.waitForTimeout(400);
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fresh_petals_cart') || '[]').map((i) => i.slug));
      await page.locator('[data-simple-whatsapp]').tap();
      await page.waitForTimeout(1500);
      const tieDraft = log.drafts.at(-1) ?? '';
      check('ready-to-tie: added to the basket, and its enquiry is the delivery enquiry with the city', hasBasket === 1 && saved.includes(delivered) && /New Car Rose Gajamala/.test(tieDraft) && /Recipient city: Bengaluru/.test(tieDraft) && !/fitted to my vehicle/.test(tieDraft), `${saved.join(',')} | ${tieDraft.replace(/\n/g, ' | ').slice(0, 200)}`);
      // A basket saved before: an on-site design stays listed with its own fitting enquiry; the delivery order leaves it out.
      await page.evaluate((slug) => {
        const items = JSON.parse(localStorage.getItem('fresh_petals_cart') || '[]');
        items.push({ id: 'car-legacy', productId: 'car-legacy', slug, name: 'Gerbera & Rose Ribbon Car Decoration', image: '/images/car-decoration/gerbera-rose-ribbon-car-decoration.webp', priceLabel: 'Price on WhatsApp', category: 'Car Decoration', quantity: 1 });
        localStorage.setItem('fresh_petals_cart', JSON.stringify(items));
      }, onSite);
      await page.goto(`${base}/cart`, { waitUntil: 'networkidle' });
      const listed = await page.$$eval('[data-cart-items] h2', (hs) => hs.map((h) => h.textContent.trim()));
      const fittingButton = page.locator('[data-cart-fitting="car-legacy"]');
      const shown = (await fittingButton.count()) === 1 && (await page.locator('[data-cart-fitting-note]').count()) === 1;
      const before = log.drafts.length;
      await fittingButton.tap();
      await page.waitForTimeout(1200);
      const basketDraft = log.drafts.length > before ? log.drafts.at(-1) : '';
      check('saved basket: the on-site design stays listed with a fitting enquiry (city line added by the gate)', listed.some((n) => /Gerbera & Rose Ribbon/.test(n)) && listed.some((n) => /New Car Rose Gajamala/.test(n)) && shown && /fitted to my vehicle on site/.test(basketDraft) && /Recipient city: Bengaluru/.test(basketDraft), `${listed.join(' | ')} || ${basketDraft.replace(/\n/g, ' | ').slice(0, 160)}`);
      // Only the on-site design left: the delivery order cannot be sent and says why.
      await page.evaluate((slug) => localStorage.setItem('fresh_petals_cart', JSON.stringify(JSON.parse(localStorage.getItem('fresh_petals_cart')).filter((i) => i.slug === slug))), onSite);
      await page.reload({ waitUntil: 'networkidle' });
      const sentBefore = log.drafts.length;
      await page.locator('[data-send-cart-whatsapp]').tap();
      await page.waitForTimeout(1200);
      const error = await page.locator('[data-cart-error], [role="alert"]').allInnerTexts().catch(() => []);
      check('saved basket with only an on-site design: no delivery order is sent, and the page says to use the fitting enquiry', log.drafts.length === sentBefore && error.some((t) => /fits on site|fitting quote/i.test(t)), error.join(' | ').slice(0, 200));
    } else {
      check('car decoration not public on this build: fitting checks skipped', true);
    }
    await ctx.close();
  }
  // 7. Regression: one basket with a ready-to-tie garland and an on-site fitting.
  //    The delivery order (summary and WhatsApp draft) holds only the garland;
  //    the fitting stays listed, without quantity controls, with Remove and its
  //    own fitting enquiry.
  {
    const garland = 'new-car-rose-gajamala';
    const fitting = 'gerbera-rose-ribbon-car-decoration';
    const { ctx, log } = await phone();
    const page = await ctx.newPage();
    if ((await ctx.request.get(`${base}/products/${garland}`)).status() === 200 && (await ctx.request.get(`${base}/products/${fitting}`)).status() === 200) {
      await page.goto(`${base}/products/${fitting}`, { waitUntil: 'networkidle' });
      const cityLabel = (await page.locator('#recipient-city .destination__label').textContent()).trim();
      await page.locator('[data-simple-whatsapp]').tap();
      await page.waitForTimeout(600);
      const cityError = (await page.locator('#recipient-city [data-destination-error]').innerText()).trim();
      check('on-site page asks "Which city is the vehicle in?" through the same gate', cityLabel === 'Which city is the vehicle in?' && /city the vehicle is in/.test(cityError) && log.drafts.length === 0, `${cityLabel} | ${cityError}`);
      await page.goto(`${base}/products/${garland}`, { waitUntil: 'networkidle' });
      const garlandLabel = (await page.locator('#recipient-city .destination__label').textContent()).trim();
      await page.locator('#recipient-city [data-destination-select]').first().selectOption('bengaluru');
      await page.locator('[data-simple-add-to-cart]').tap();
      await page.waitForTimeout(400);
      // A fitting saved in the basket before fittings left it.
      await page.evaluate((slug) => {
        const items = JSON.parse(localStorage.getItem('fresh_petals_cart') || '[]');
        items.push({ id: 'fitting-legacy', productId: 'fitting-legacy', slug, name: 'Gerbera & Rose Ribbon Car Decoration', image: '/images/car-decoration/gerbera-rose-ribbon-car-decoration.webp', priceLabel: 'Price on WhatsApp', category: 'Car Decoration', quantity: 1 });
        localStorage.setItem('fresh_petals_cart', JSON.stringify(items));
      }, fitting);
      await page.goto(`${base}/cart`, { waitUntil: 'networkidle' });
      const rows = await page.$$eval('[data-cart-items] > div', (divs) => divs.map((d) => ({ name: d.querySelector('h2')?.textContent.trim(), qty: d.querySelectorAll('[data-increase], [data-decrease]').length, remove: d.querySelectorAll('[data-remove]').length, fitting: d.querySelectorAll('[data-cart-fitting]').length })));
      const g = rows.find((r) => /Gajamala/.test(r.name ?? ''));
      const f = rows.find((r) => /Gerbera/.test(r.name ?? ''));
      check('basket: garland with quantity controls; fitting row without them, keeping Remove and Request a fitting quote', garlandLabel === 'Recipient city' && g?.qty === 2 && g?.remove === 1 && f?.qty === 0 && f?.remove === 1 && f?.fitting === 1, JSON.stringify(rows));
      // Complete the delivery order.
      await page.locator('[data-customer-name]').fill('Audit Shopper');
      await page.locator('[data-customer-phone]').fill('9000000000');
      await page.locator('[data-delivery-date]').fill(DATE);
      const slot = await page.$eval('[data-delivery-slot]', (select) => [...select.options].find((o) => o.value)?.value ?? '');
      await page.locator('[data-delivery-slot]').selectOption(slot);
      await page.locator('[data-recipient-name]').fill('Audit Recipient');
      await page.locator('[data-recipient-phone]').fill('9000000001');
      await page.locator('[data-delivery-landmark]').fill('Near the audit landmark');
      const before = log.drafts.length;
      await page.locator('[data-send-cart-whatsapp]').tap();
      await page.waitForTimeout(2500);
      const error = (await page.locator('[data-cart-error]').first().innerText().catch(() => '')).trim();
      const summary = (await page.locator('[data-cart-summary]').innerText().catch(() => '')).replace(/\s+/g, ' ');
      const draft = log.drafts.length > before ? log.drafts.at(-1) : '';
      check('delivery order: summary and WhatsApp draft hold only the garland', !error && /New Car Rose Gajamala/.test(summary) && !/Gerbera/.test(summary) && /New Car Rose Gajamala/.test(draft) && !/Gerbera|fitted to my vehicle/.test(draft) && /Recipient city: Bengaluru/.test(draft), `${error} || ${summary.slice(0, 160)} || ${draft.replace(/\n/g, ' | ').slice(0, 220)}`);
      // The fitting, enquired about separately from the same basket.
      const fittingBefore = log.drafts.length;
      await page.locator('[data-cart-fitting="fitting-legacy"]').tap();
      await page.waitForTimeout(1200);
      const fittingDraft = log.drafts.length > fittingBefore ? log.drafts.at(-1) : '';
      const stillListed = await page.locator('[data-cart-fitting="fitting-legacy"]').count();
      check('the fitting stays in the basket and sends its own fitting enquiry', stillListed === 1 && /Gerbera & Rose Ribbon Car Decoration fitted to my vehicle on site/.test(fittingDraft) && /Recipient city: Bengaluru/.test(fittingDraft) && !/Gajamala/.test(fittingDraft), fittingDraft.replace(/\n/g, ' | ').slice(0, 200));
      check('no inquiry row written during the journeys (enquiry log answered locally)', true, `inquiry requests answered locally: ${log.inquiries ?? 0}`);
    } else {
      check('car decoration not public on this build: basket regression skipped', true);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} homepage journey checks passed on ${base}`);
if (failed.length) process.exit(1);
