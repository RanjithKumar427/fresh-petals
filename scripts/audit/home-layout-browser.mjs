// Homepage layout measurements in a real browser, for a preview, production
// or local static build:
//   node scripts/audit/home-layout-browser.mjs <base-url> [--shots <dir>] [--json <file>]
// Read-only. WhatsApp and Google Analytics requests are intercepted and
// answered locally. Reports, per viewport (320, 360x640, 390x844, 768, 1440):
// horizontal overflow, the positions of the search control, the Bouquets,
// Wedding Garlands and Pooja Flowers links, the hero image and the first
// featured bouquet image, and whether each lies within the first screen.
// Needs playwright-core and Google Chrome.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const base = (args[0] ?? '').replace(/\/$/, '');
if (!/^(https:\/\/|http:\/\/127\.0\.0\.1:\d+$)/.test(base)) throw new Error('Usage: node scripts/audit/home-layout-browser.mjs <base-url> [--shots dir] [--json file]');
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const VIEWPORTS = [
  { name: '320', width: 320, height: 640, mobile: true },
  { name: '360', width: 360, height: 640, mobile: true },
  { name: '390', width: 390, height: 844, mobile: true },
  { name: '768', width: 768, height: 1024, mobile: true },
  { name: '1440', width: 1440, height: 900, mobile: false },
];

const browser = await chromium.launch({ channel: 'chrome' });
const report = {};
try {
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile });
    await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => route.fulfill({ status: 204, body: '' }));
    await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => route.fulfill({ status: 204, body: '' }));
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const m = await page.evaluate(() => {
      const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
      const first = (selector, test = () => true) => [...document.querySelectorAll(selector)].find((el) => visible(el) && test(el));
      const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY), left: Math.round(r.left), height: Math.round(r.height), width: Math.round(r.width) }; };
      const main = document.querySelector('main') ?? document.body;
      const link = (href) => first(`main a[href="${href}"]`);
      return {
        scrollWidth: document.documentElement.scrollWidth,
        search: box(first('header a[href="/search"], header [data-search-open], header button[aria-label*="earch" i], header a[aria-label*="earch" i]')),
        basket: box(first('header [data-cart-count], header a[href="/cart"], header [aria-label*="asket" i]')),
        menu: box(first('header [data-mobile-menu-open]')),
        bouquets: box(link('/categories/bouquets')),
        garlands: box(link('/categories/garlands')),
        pooja: box(link('/categories/pooja-flowers')),
        heroImage: box(first('main [data-home-hero-image]')),
        firstFeatured: box(first('main [data-featured-bouquet] img')),
        highPriority: document.querySelectorAll('img[fetchpriority="high"]').length,
        eagerBelow: [...main.querySelectorAll('img')].filter((img) => img.getAttribute('loading') !== 'lazy' && img.getBoundingClientRect().top + scrollY > innerHeight * 1.2).length,
        sections: [...main.querySelectorAll(':scope > section, :scope > div > section')].map((section) => section.querySelector('h1, h2')?.textContent?.trim().replace(/\s+/g, ' ')).filter(Boolean),
        smallTargets: [...main.querySelectorAll('a, button')].filter((el) => visible(el) && el.getBoundingClientRect().height < 24 && !el.closest('p, li p')).map((el) => (el.textContent ?? '').trim().slice(0, 30)).slice(0, 8),
      };
    });
    const fold = vp.height;
    m.withinFirstScreen = Object.fromEntries(['search', 'bouquets', 'garlands', 'pooja'].map((key) => [key, Boolean(m[key] && m[key].bottom <= fold)]));
    m.firstFeaturedScreens = m.firstFeatured ? +(m.firstFeatured.top / fold).toFixed(2) : null;
    report[vp.name] = m;
    console.log(`${vp.name}: overflow ${m.scrollWidth > vp.width ? `YES (${m.scrollWidth})` : 'no'}; search ${m.search?.top ?? '—'}; bouquets ${m.bouquets?.top ?? '—'}; garlands ${m.garlands?.top ?? '—'}; pooja ${m.pooja?.top ?? '—'}; hero ${m.heroImage?.top ?? '—'}; first featured ${m.firstFeatured?.top ?? '—'} (${m.firstFeaturedScreens ?? '—'} screens); high-priority ${m.highPriority}; first screen ${JSON.stringify(m.withinFirstScreen)}`);
    if (shots && (vp.name === '390' || vp.name === '1440' || vp.name === '360')) {
      await page.screenshot({ path: `${shots}/home-${vp.name}-first-screen.png` });
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${shots}/home-${vp.name}-full.png`, fullPage: true });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`sections (390): ${report['390'].sections.join(' → ')}`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 2));
