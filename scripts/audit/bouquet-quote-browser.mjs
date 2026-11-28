// Bouquet quick quote and the full Bengaluru range in a phone-sized browser
// (390×844, touch), for a preview or production URL:
//   node scripts/audit/bouquet-quote-browser.mjs https://onlyfreshpetals.in
// Read-only. Every WhatsApp and Google Analytics request is intercepted and
// answered locally, so no message and no analytics event leaves the browser;
// the enquiry event the page would send is read from window.fpTrack instead.
// Needs playwright-core and Google Chrome.
import { chromium } from 'playwright-core';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https:\/\//.test(base)) throw new Error('Usage: node scripts/audit/bouquet-quote-browser.mjs https://host');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const isoDate = (days) => new Date(Date.now() + days * 86400000 + 5.5 * 3600000).toISOString().slice(0, 10);
const DATE = isoDate(7);
const AREA = 'Indiranagar 560038';

const browser = await chromium.launch({ channel: 'chrome' });
const contexts = [];
async function phone({ savedCity } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  contexts.push(ctx);
  const log = { drafts: [], analytics: 0 };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(decodeURIComponent(route.request().url().replace(/\+/g, ' '))); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'intercepted' }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => { log.analytics++; return route.fulfill({ status: 204, body: '' }); });
  // The page's own enquiry events, recorded instead of sent.
  await ctx.addInitScript((saved) => {
    window.__events = [];
    Object.defineProperty(window, 'fpTrack', { configurable: true, get: () => (name, params) => window.__events.push({ name, params: params ?? {} }), set: () => {} });
    if (saved) { localStorage.setItem('fresh_petals_destination_city', saved); localStorage.setItem('fresh_petals_destination_confirmed', saved); }
  }, savedCity ?? null);
  return { ctx, log };
}
const events = (page) => page.evaluate(() => window.__events.filter((event) => event.name === 'whatsapp_enquiry_click'));

try {
  // 1. Red Affair, no city: the brief is filled, the enquiry is blocked and sends nothing.
  {
    const { ctx, log } = await phone();
    const page = await ctx.newPage();
    await page.goto(`${base}/products/red-affair`, { waitUntil: 'networkidle' });
    const brief = page.locator('[data-quick-quote]');
    check('Red Affair: quick quote fields on a phone (date, locality or pincode)', (await brief.isVisible()) && (await page.locator('[data-quote-brief-date]').getAttribute('min')) !== null);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    check('Red Affair: no horizontal overflow at 390px', width <= 390, `${width}px`);
    await page.locator('[data-quote-brief-date]').fill(DATE);
    await page.locator('[data-quote-brief-area]').fill(AREA);
    await page.locator('[data-simple-whatsapp]').tap();
    await page.waitForTimeout(800);
    check('Red Affair, no city: blocked, no WhatsApp, no enquiry event', log.drafts.length === 0 && (await events(page)).length === 0 && (await page.locator('#recipient-city [data-destination-error]').first().isVisible()));

    // 2. Bengaluru chosen: the draft carries the design, link, city, date and area.
    await page.locator('#recipient-city [data-destination-select]').first().selectOption('bengaluru');
    await page.locator('[data-simple-whatsapp]').tap();
    await page.waitForTimeout(1500);
    const draft = log.drafts.at(-1) ?? '';
    const pretty = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${DATE}T00:00:00Z`)).replace(/,/g, '');
    check('Red Affair, Bengaluru: draft has design, link, city, date and area', /Red Affair/.test(draft) && /\/products\/red-affair/.test(draft) && /Recipient city: Bengaluru/.test(draft) && draft.includes(`Preferred delivery date: ${pretty}`) && draft.includes(`Locality or pincode: ${AREA}`), draft.replace(/\n/g, ' | ').slice(0, 400));
    check('Red Affair, Bengaluru: no name, phone or full address asked', !/phone|recipient name|full address/i.test(draft));
    const sent = await events(page);
    check('Red Affair, Bengaluru: one whatsapp_enquiry_click, without the date or area', sent.length === 1 && !JSON.stringify(sent).includes(AREA) && !JSON.stringify(sent).includes(DATE) && !/560038|Indiranagar/.test(JSON.stringify(sent)), JSON.stringify(sent));
  }

  // 3. A saved city from an earlier visit: no new choice needed; empty fields stay as labelled lines.
  {
    const { ctx, log } = await phone({ savedCity: 'mysuru' });
    const page = await ctx.newPage();
    await page.goto(`${base}/products/red-affair`, { waitUntil: 'networkidle' });
    await page.locator('[data-quote-brief-date]').fill(DATE);
    await page.locator('[data-simple-whatsapp]').tap();
    await page.waitForTimeout(1500);
    const draft = log.drafts.at(-1) ?? '';
    check('Red Affair, saved city: draft uses it, date filled, locality left to complete', /Recipient city: Mysuru/.test(draft) && /Preferred delivery date: \S/.test(draft) && /Locality or pincode: \n/.test(draft), draft.replace(/\n/g, ' | ').slice(0, 400));
  }

  // 4. Bengaluru hub → every bouquet, then the featured selection, on a phone.
  {
    const { ctx } = await phone();
    const page = await ctx.newPage();
    await page.goto(`${base}/locations/bengaluru`, { waitUntil: 'networkidle' });
    const all = page.locator('[data-city-all-bouquets]');
    const label = (await all.textContent())?.trim() ?? '';
    const count = Number(label.match(/(\d+)/)?.[1]);
    await all.tap();
    await page.waitForURL(/collection=all-bouquets/);
    await page.waitForFunction(() => /^All \d+ products/.test(document.querySelector('[data-shop-summary]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
    const national = await (await ctx.newPage()).goto(`${base}/categories/bouquets`).then(async (response) => {
      const html = await response.text();
      return new Set([...html.split('<main')[1].matchAll(/href="\/products\/([a-z0-9-]+)/g)].map((m) => m[1])).size;
    });
    const summary = (await page.locator('[data-shop-summary]').textContent()) ?? '';
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    check('Bengaluru: "Browse all bouquets" opens every published bouquet', /Browse all \d+ bouquets for Bengaluru/.test(label) && count === national && new URL(page.url()).searchParams.get('collection') === 'all-bouquets' && summary.includes(`All ${national} products`), `${label} | national ${national} | ${summary.trim()}`);
    check('Bengaluru shop: noindex, follow', robots === 'noindex, follow');
    const featured = page.locator('[data-shop-collection="bouquets"]');
    await featured.scrollIntoViewIfNeeded();
    await featured.tap();
    await page.waitForURL(/collection=bouquets(&|$)/);
    await page.waitForFunction(() => /^All \d+ products/.test(document.querySelector('[data-shop-summary]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
    const after = (await page.locator('[data-shop-summary]').textContent()) ?? '';
    check('Bengaluru shop: switching to the featured collection works on a phone', new URL(page.url()).searchParams.get('collection') === 'bouquets' && /All \d+ products/.test(after) && !after.includes(`All ${national} `), after.trim());
  }

  // 5. The detailed order flow is unchanged: its own fields, and nothing sent while incomplete.
  {
    const { ctx, log } = await phone({ savedCity: 'bengaluru' });
    const page = await ctx.newPage();
    await page.goto(`${base}/products/red-affair`, { waitUntil: 'networkidle' });
    await page.locator('[data-delivery-details-panel] > summary').tap();
    const fields = await page.locator('[data-option-pincode]').isVisible();
    const send = page.getByRole('button', { name: 'Enquire on WhatsApp with these details' });
    await send.scrollIntoViewIfNeeded();
    await send.tap();
    await page.waitForTimeout(800);
    check('detailed order flow: fields shown, incomplete details send nothing', fields && log.drafts.length === 0 && (await events(page)).length === 0);
  }

  // 6. A non-bouquet enquiry keeps its own draft (no brief).
  {
    const { ctx, log } = await phone({ savedCity: 'bengaluru' });
    const page = await ctx.newPage();
    await page.goto(`${base}/products/marigold-rose-car-mala`, { waitUntil: 'networkidle' });
    const hasBrief = await page.locator('[data-quick-quote]').count();
    await page.locator('[data-simple-whatsapp]').tap();
    await page.waitForTimeout(1500);
    const draft = log.drafts.at(-1) ?? '';
    check('car decoration enquiry: unchanged draft, no quote brief', hasBrief === 0 && /Traditional Marigold & Rose Car Mala/.test(draft) && /Recipient city: Bengaluru/.test(draft) && !/Preferred delivery date|Locality or pincode/.test(draft), draft.replace(/\n/g, ' | ').slice(0, 300));
  }
} finally {
  await Promise.all(contexts.map((ctx) => ctx.close().catch(() => {})));
  await browser.close();
}

const failed = results.filter((result) => !result.ok);
console.log(`${results.length - failed.length}/${results.length} bouquet quote checks passed on ${base}`);
process.exit(failed.length ? 1 : 0);
