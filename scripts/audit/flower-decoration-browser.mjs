// Fresh Flower Decoration in a phone-sized browser (390×844, touch), for a
// preview or production URL where the designs are published:
//   node scripts/audit/flower-decoration-browser.mjs https://host
// (http://127.0.0.1:<port> is accepted for a local static build.)
// Read-only. Every WhatsApp and Google Analytics request is intercepted and
// answered locally, so no message and no analytics event leaves the browser;
// the enquiry event the page would send is read from window.fpTrack instead.
// Needs playwright-core and Google Chrome.
import { chromium } from 'playwright-core';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^(https:\/\/|http:\/\/127\.0\.0\.1:\d+$)/.test(base)) throw new Error('Usage: node scripts/audit/flower-decoration-browser.mjs https://host');

const DESIGNS = {
  'fresh-flower-door-corner': { name: 'Fresh Flower Door Corner', unit: 'Quoted per doorway', job: 'doorway', label: 'Reference image', quoting: /one corner cluster/ },
  'l-shaped-door-flower-decoration': { name: 'L-Shaped Door Flower Decoration', unit: 'Quoted per doorway, with a left or right drop', job: 'entrance', label: 'Reference image', quoting: /full door header and down one side/, extra: /Drop on the left or the right: / },
  'full-floral-entrance-frame': { name: 'Full Floral Entrance Frame', unit: 'Quoted per entrance', job: 'entrance', label: 'Reference image', quoting: /top and both sides of one entrance.*whether a frame is supplied/, extra: /whether a frame is supplied and whether it is a rental/ },
  'traditional-flower-swag-entrance': { name: 'Traditional Flower Swag Entrance', unit: 'Quoted per entrance', job: 'entrance', label: 'Reference image', quoting: /larger set-up.*layered hanging swags across one entrance/, extra: /Side drops wanted/ },
  'marigold-white-pooja-frame-flowers': { name: 'Marigold & White Flower Pooja Frame', unit: 'Quoted per shrine frame', job: 'pooja', label: 'Flower-style reference', quoting: /one shallow swag and two short drops/ },
  'low-table-flower-centrepiece': { name: 'Low Table Centrepiece', unit: 'Quoted per table', job: 'tables', label: 'Reference image', quoting: /one low round arrangement per table/ },
  'reception-desk-flower-pair': { name: 'Reception Desk Flower Pair', unit: 'Quoted per counter (a matching pair)', job: 'counters', label: 'Reference image', quoting: /floor arrangement is separate/ },
};

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const browser = await chromium.launch({ channel: 'chrome' });
async function phone({ savedCity } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  const log = { drafts: [], analytics: 0 };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(decodeURIComponent(new URL(route.request().url()).searchParams.get('text') ?? '')); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => { log.analytics++; return route.fulfill({ status: 204, body: '' }); });
  await ctx.addInitScript((saved) => {
    window.__events = [];
    Object.defineProperty(window, 'fpTrack', { configurable: true, get: () => (name, params) => window.__events.push({ name, params: params ?? {} }), set: () => {} });
    if (saved) { localStorage.setItem('fresh_petals_destination_city', saved); localStorage.setItem('fresh_petals_destination_confirmed', saved); }
  }, savedCity ?? null);
  // A new tab opened by an enquiry link goes through the same routes; close it once its request is recorded.
  ctx.on('page', async (popup) => { if (await popup.opener()) popup.waitForLoadState().catch(() => {}).then(() => popup.close().catch(() => {})); });
  return { ctx, log };
}
const enquiries = (page) => page.evaluate(() => window.__events.filter((event) => event.name === 'whatsapp_enquiry_click'));
const settle = (page) => page.waitForTimeout(1200);

try {
  // 1. The hub on a phone: title, canonical, sections, minimal cards, packages, no overflow.
  {
    const { ctx, log } = await phone();
    const page = await ctx.newPage();
    await page.goto(`${base}/categories/events`, { waitUntil: 'networkidle' });
    check('hub: search title', (await page.title()) === 'Fresh Flower Decoration in Bengaluru | Fresh Petals', await page.title());
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    check('hub: canonical is /categories/events', /\/categories\/events$/.test(canonical ?? ''), canonical ?? 'none');
    const cards = await page.locator('[data-decoration-card]').count();
    check('hub: seven design cards', cards === 7, `${cards}`);
    const doorCards = await page.locator('[data-decoration-section="door-flower-decoration"] [data-decoration-card]').evaluateAll((els) => els.map((el) => el.getAttribute('data-decoration-card')));
    check('hub: four designs under Door Flower Decoration', doorCards.join(',') === 'fresh-flower-door-corner,l-shaped-door-flower-decoration,full-floral-entrance-frame,traditional-flower-swag-entrance', doorCards.join(','));
    const srcs = await page.locator('[data-decoration-card] img').evaluateAll((els) => els.map((el) => el.getAttribute('src')));
    check('hub: a distinct image on every card', new Set(srcs).size === 7);
    const sections = await page.locator('[data-decoration-section]').evaluateAll((els) => els.map((el) => el.getAttribute('data-decoration-section')));
    check('hub: three sections in order', JSON.stringify(sections) === JSON.stringify(['door-flower-decoration', 'pooja-backdrop-flowers', 'table-reception-flowers']), sections.join(', '));
    for (const [slug, design] of Object.entries(DESIGNS)) {
      const card = page.locator(`[data-decoration-card="${slug}"]`);
      const parts = await card.evaluate((el) => ({ imgs: el.querySelectorAll('img').length, titles: el.querySelectorAll('h3').length, unit: el.querySelector('[data-decoration-unit]')?.textContent?.trim(), buttons: [...el.querySelectorAll('a, button')].filter((a) => /quote|whatsapp|basket/i.test(a.textContent ?? '')).map((a) => a.textContent.trim()), text: el.innerText }));
      await card.scrollIntoViewIfNeeded();
      await card.locator('img').evaluate((el) => (el.complete ? null : new Promise((done) => { el.addEventListener('load', done, { once: true }); el.addEventListener('error', done, { once: true }); setTimeout(done, 8000); })));
      const img = await card.locator('img').evaluate((el) => ({ src: el.currentSrc || el.src, loaded: el.complete && el.naturalWidth > 0, fit: getComputedStyle(el).objectFit }));
      check(`hub card ${slug}: its own photo loads, uncropped, labelled "${design.label}"`, img.loaded && img.src.includes(`/images/flower-decoration/${slug}`) && img.fit === 'contain' && (await card.locator('[data-reference-image]').innerText()).trim().toLowerCase() === design.label.toLowerCase(), JSON.stringify(img));
      check(`hub card ${slug}: one photo, one title, one unit line, one Request a quote`, parts.imgs === 1 && parts.titles === 1 && parts.unit === design.unit && parts.buttons.length === 1 && parts.buttons[0] === 'Request a quote' && !/₹|\d{3,}/.test(parts.text), JSON.stringify(parts));
    }
    const packs = await page.locator('[data-decoration-package]').evaluateAll((els) => els.map((el) => el.getAttribute('data-decoration-package')));
    check('hub: both packages while every design is published', packs.join(',') === 'door-pooja-flowers,office-opening-flowers', packs.join(','));
    check('hub: scheduled-job note', /Not part of 2-hour delivery/.test(await page.locator('[data-decoration-schedule]').innerText()));
    check('hub: basket and table decor kept as a related choice', (await page.locator('[data-related-section="also-for-events"]').count()) === 1);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    check('hub: no horizontal overflow at 390px', width <= 390, `${width}px`);
    await page.screenshot({ path: '/tmp/decoration-hub-phone.png', fullPage: false });

    // 2. No city: blocked, nothing sent.
    for (const slug of ['l-shaped-door-flower-decoration', 'full-floral-entrance-frame', 'traditional-flower-swag-entrance']) {
      await page.locator(`[data-decoration-quote="${slug}"]`).tap();
      await settle(page);
      await page.keyboard.press('Escape').catch(() => {});
    }
    await page.locator('[data-decoration-quote="fresh-flower-door-corner"]').tap();
    await settle(page);
    check('hub, no city: blocked for the new designs and the door corner, no WhatsApp, no enquiry event', log.drafts.length === 0 && (await enquiries(page)).length === 0 && (await page.locator('[data-destination-error]:not([hidden])').count()) > 0);

    // 3. Another city: blocked with the Bengaluru message, nothing sent.
    await page.locator('#recipient-city [data-destination-select]').first().selectOption('hyderabad');
    await settle(page);
    for (const slug of ['l-shaped-door-flower-decoration', 'full-floral-entrance-frame', 'traditional-flower-swag-entrance']) {
      await page.locator(`[data-decoration-quote="${slug}"]`).tap();
      await settle(page);
    }
    await page.locator('[data-decoration-quote="fresh-flower-door-corner"]').tap();
    await settle(page);
    const message = await page.locator('[data-destination-error]:not([hidden])').first().textContent().catch(() => '');
    check('hub, Hyderabad: all four door designs blocked, Bengaluru-only message, nothing sent', log.drafts.length === 0 && (await enquiries(page)).length === 0 && /Bengaluru only/.test(message ?? ''), message ?? '');

    // 4. Bengaluru: each design and package sends its own draft and one event.
    await page.locator('#recipient-city [data-destination-select]').first().selectOption('bengaluru');
    await settle(page);
    for (const [slug, design] of Object.entries(DESIGNS)) {
      const before = log.drafts.length;
      await page.locator(`[data-decoration-quote="${slug}"]`).tap();
      await settle(page);
      const draft = log.drafts[before] ?? '';
      const needs = design.job === 'doorway' || design.job === 'pooja'
        ? /Approximate width/.test(draft) && /Set-up time: /.test(draft) && /attach a photo/.test(draft)
        : design.job === 'entrance' ? /Opening width and height: /.test(draft) && /Set-up time: /.test(draft) && /attach a photo of the venue/.test(draft) && /^Colours: /m.test(draft) && /Please confirm in the quote: .*fitt.*rental.*removal/.test(draft) && design.extra.test(draft)
        : design.job === 'tables' ? /Number of tables: /.test(draft) && /Option: Pink Rose \/ Coral Gerbera & Rose/.test(draft) : /Number of counters: /.test(draft);
      check(`hub, Bengaluru, ${slug}: draft names it, city, date, locality and job details`, log.drafts.length === before + 1 && draft.includes(design.name) && /Recipient city: Bengaluru/.test(draft) && /Event date: /.test(draft) && /Locality or pincode in Bengaluru: /.test(draft) && (/fitting, any rental and removal/.test(draft) || design.job === 'entrance') && /not 2-hour delivery/.test(draft) && needs, draft.replace(/\n/g, ' | ').slice(0, 420));
    }
    for (const pack of ['door-pooja-flowers', 'office-opening-flowers']) {
      const before = log.drafts.length;
      await page.locator(`[data-decoration-quote="${pack}"]`).tap();
      await settle(page);
      const draft = log.drafts[before] ?? '';
      check(`hub, Bengaluru, package ${pack}: draft names the package and asks which entrance`, log.drafts.length === before + 1 && /Which entrance or doorway: /.test(draft) && /Recipient city: Bengaluru/.test(draft) && (pack === 'door-pooja-flowers' ? /Door \+ Pooja Flowers/.test(draft) : /Office Opening Flowers/.test(draft) && /Number of counters/.test(draft)), draft.replace(/\n/g, ' | ').slice(0, 420));
    }
    const sent = await enquiries(page);
    check('hub: one enquiry event per sent draft, none for blocked taps', sent.length === log.drafts.length, `${sent.length} events, ${log.drafts.length} drafts`);
    console.log(`  (${log.analytics} analytics request(s) intercepted, none sent)`);
    await ctx.close();
  }

  // 5. A design page: quote-only, no basket or gift panel, the gate on its own selector.
  {
    const { ctx, log } = await phone({ savedCity: 'mumbai' });
    const page = await ctx.newPage();
    await page.goto(`${base}/products/low-table-flower-centrepiece`, { waitUntil: 'networkidle' });
    check('product page: quote-only label, no amount', (await page.locator('[data-quote-only-price]').innerText()).trim() === 'Price on WhatsApp');
    check('product page: no basket, gift panel or customise link', (await page.locator('[data-simple-add-to-cart], [data-delivery-details-panel], [data-customise-whatsapp]').count()) === 0);
    const covers = await page.locator('[data-decoration-covers]').innerText();
    check('product page: vessel stated in what the quote covers', /vessel, included in the quote/.test(covers), covers.replace(/\n/g, ' | '));
    await page.locator('[data-decoration-quote="low-table-flower-centrepiece"]').tap();
    await settle(page);
    check('product page, saved Mumbai: blocked, nothing sent', log.drafts.length === 0 && (await enquiries(page)).length === 0);
    await page.locator('#recipient-city [data-destination-select]').first().selectOption('bengaluru');
    await settle(page);
    await page.locator('[data-decoration-quote="low-table-flower-centrepiece"]').tap();
    await settle(page);
    check('product page, Bengaluru: one draft with the table count', log.drafts.length === 1 && /Number of tables: /.test(log.drafts[0]) && /Recipient city: Bengaluru/.test(log.drafts[0]));
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    check('product page: no horizontal overflow at 390px', width <= 390, `${width}px`);
    await page.screenshot({ path: '/tmp/decoration-product-phone.png', fullPage: false });
    for (const [slug, design] of Object.entries(DESIGNS)) {
      const p = await ctx.newPage();
      await p.goto(`${base}/products/${slug}`, { waitUntil: 'networkidle' });
      const caption = (await p.locator('[data-representative-photo]').innerText().catch(() => '')).replace(/\s+/g, ' ');
      const loaded = await p.locator('main img').first().evaluate((el) => el.complete && el.naturalWidth > 0);
      check(`product page ${slug}: photo loads, caption "${design.label}" says what we quote`, loaded && caption.startsWith(`${design.label}:`) && design.quoting.test(caption), caption.slice(0, 260));
      await p.close();
    }
    const pooja = await ctx.newPage();
    await pooja.goto(`${base}/products/marigold-white-pooja-frame-flowers`, { waitUntil: 'networkidle' });
    check('pooja page: says no frame is supplied', /no frame is supplied/.test(await pooja.locator('[data-decoration-covers]').innerText()));
    const flower = await ctx.newPage();
    const response = await flower.goto(`${base}/categories/flower-decoration`, { waitUntil: 'domcontentloaded' });
    const aliasCanonical = await flower.locator('link[rel="canonical"]').getAttribute('href').catch(() => null);
    check('/categories/flower-decoration: canonical to the hub', response?.ok() && /\/categories\/events$/.test(aliasCanonical ?? ''), aliasCanonical ?? 'none');
    await ctx.close();
  }

  // 6. Discovery: directory, corporate, housewarming and pooja link the hub or published designs.
  {
    const { ctx } = await phone();
    const page = await ctx.newPage();
    await page.goto(`${base}/collections`, { waitUntil: 'domcontentloaded' });
    check('collection directory links the hub', (await page.locator('a[href="/categories/events"]', { hasText: 'Fresh flower decoration (Bengaluru)' }).count()) > 0);
    await page.goto(`${base}/categories/corporate-floral-gifting`, { waitUntil: 'domcontentloaded' });
    check('corporate: office openings section with the package', (await page.locator('#corporate-events').innerText()) === 'Flowers for office openings and events' && (await page.locator('[data-corporate-decoration-link][href="/categories/events#office-opening-flowers"]').count()) === 1);
    for (const slug of ['housewarming', 'pooja']) {
      await page.goto(`${base}/occasions/${slug}`, { waitUntil: 'domcontentloaded' });
      const links = await page.locator('[data-occasion-decoration] a').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
      check(`/occasions/${slug}: links the door and pooja designs`, links.includes('/products/fresh-flower-door-corner') && links.includes('/products/marigold-white-pooja-frame-flowers') && !links.includes('/products/low-table-flower-centrepiece'), links.join(', '));
    }
    await page.goto(`${base}/locations/hyderabad/shop`, { waitUntil: 'domcontentloaded' });
    check('Hyderabad shop view leaves the designs out', (await page.content()).includes('fresh-flower-door-corner') === false);
    await ctx.close();
  }
} finally {
  await browser.close();
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
