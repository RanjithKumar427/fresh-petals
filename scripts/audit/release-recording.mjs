// One uninterrupted phone recording (390x844, touch) of the released site:
// cold homepage entrance by touch, a pause at the midpoint, Shop bouquets, a
// flower filter, a quote from a card below the first row through the city
// step (Bengaluru), then a garland design with its code, and car decoration.
// Isolated context; WhatsApp, analytics and the enquiry log are intercepted.
//   node release-recording.mjs https://onlyfreshpetals.in <out-dir>
import { chromium } from 'playwright-core';
import { mkdirSync, renameSync, readdirSync } from 'node:fs';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
const out = process.argv[3] ?? 'recording';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir: out, size: { width: 390, height: 844 } } });
const drafts = [];
await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { drafts.push(new URL(route.request().url()).searchParams.get('text') ?? ''); return route.fulfill({ status: 200, contentType: 'text/html', body: '<p style="font:16px sans-serif;padding:24px">WhatsApp draft intercepted by the test (not sent).</p>' }); });
await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => route.fulfill({ status: 204, body: '' }));
await ctx.route((u) => u.pathname === '/api/inquiries', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
const page = await ctx.newPage();
ctx.on('page', (p) => { if (p !== page) p.waitForTimeout(1500).then(() => p.close()).catch(() => {}); });
const touch = async (dy, steps = 12) => {
  const cdp = await ctx.newCDPSession(page);
  const y0 = dy > 0 ? 700 : 260;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: y0 }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: y0 - (dy * i) / steps }] }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
};
const log = [];
const step = (text) => { log.push(`${new Date().toISOString()} ${text}`); console.log(text); };
try {
  step('cold homepage');
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-studio]')?.dataset.state === 'ready', null, { timeout: 15000 }).catch(() => step('entrance not ready (static hero)'));
  await page.waitForTimeout(1500);
  for (let i = 0; i < 16; i++) { const p = await page.evaluate(() => Number(document.querySelector('[data-studio]')?.dataset.progress ?? 1)); if (p >= 0.45) break; await touch(36); await page.waitForTimeout(350); }
  const mid = await page.evaluate(() => Number(document.querySelector('[data-studio]')?.dataset.progress ?? 0));
  step(`paused at progress ${mid}`);
  await page.waitForTimeout(2000);
  await page.locator('[data-studio-shop]').tap();
  await page.waitForURL(/\/categories\/bouquets/);
  step('bouquet shelf'); await page.waitForTimeout(2000);
  await page.locator('[data-shelf-toggle]').tap(); await page.waitForTimeout(900);
  await page.locator('[data-filter-group="flower"][data-filter-value="roses"]').tap(); await page.waitForTimeout(900);
  await page.locator('[data-shelf-done]').tap(); await page.waitForTimeout(1500);
  step('filtered to roses');
  const card = page.locator('[data-shop-item]:not([hidden])').nth(2);
  await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(1000);
  await card.locator('[data-whatsapp-order-link]').tap(); await page.waitForTimeout(1500);
  step('city step');
  await page.locator('[data-city-step] select').selectOption('bengaluru'); await page.waitForTimeout(900);
  await page.locator('[data-city-step-continue]').tap(); await page.waitForTimeout(2500);
  step(`draft intercepted: ${(drafts.at(-1) ?? '').split('\n').slice(0, 4).join(' | ')}`);
  await page.goto(base + '/categories/garlands', { waitUntil: 'load' }); await page.waitForTimeout(2000);
  step('garlands');
  await touch(300); await page.waitForTimeout(1500);
  await page.goto(base + '/categories/car-decoration', { waitUntil: 'load' }); await page.waitForTimeout(2000);
  step('car decoration');
  await touch(400); await page.waitForTimeout(1200); await touch(400); await page.waitForTimeout(1500);
} finally {
  const video = page.video();
  await ctx.close();
  await browser.close();
  const path = await video?.path();
  if (path) renameSync(path, `${out}/release-phone-390x844.webm`);
  console.log(log.join('\n'));
  console.log(readdirSync(out).join(' '));
}
