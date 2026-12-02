// Browser regression checks for the florist worktable entrance and the Featured landing.
import { chromium } from 'playwright-core';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!base) throw new Error('Usage: node scripts/audit/home-petals-browser.mjs <base-url>');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome', args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
async function context(viewport, options = {}) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 760, hasTouch: viewport.width < 760, ...options });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(wa\.me|whatsapp\.com|google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => route.fulfill({ status: 204, body: '' }));
  await ctx.route((url) => url.pathname === '/api/inquiries', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await ctx.addInitScript(() => {
    window.__cls = 0;
    window.__shifts = [];
    const name = (n) => (!n ? '?' : n.nodeType === 1 ? `${n.tagName.toLowerCase()}${n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}` : `text in ${n.parentElement?.tagName.toLowerCase() ?? '?'}`);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) continue;
        window.__cls += entry.value;
        window.__shifts.push(`${entry.value.toFixed(5)}@${Math.round(entry.startTime)}ms:${(entry.sources || []).map((s) => name(s.node)).join('+')}`);
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  return ctx;
}
try {
  for (const width of [320,390,1440]) {
    const ctx = await context({width,height:width === 1440 ? 900 : 844});
    const p = await ctx.newPage();
    await p.goto(base);
    const studio = p.locator('[data-studio]');
    const explore = p.locator('[data-explore]');
    await explore.waitFor();
    check(`opening ${width}: shopping is available before Explore`,await studio.locator('a').isVisible() && await studio.locator('a').getAttribute('href') === '/categories/bouquets');
    if (width === 1440) {await explore.focus();await p.keyboard.press('Enter');} else await explore.tap();
    await p.waitForSelector('[data-travel="active"]');
    await p.waitForTimeout(2700);
    const view = await studio.evaluate(s => {
      const canvas=s.querySelector('[data-garden]');
      return canvas.width > 0 && canvas.height > 0 && getComputedStyle(s.querySelector('.set')).opacity === '1' && document.documentElement.scrollWidth === innerWidth;
    });
    check(`approach ${width}: continuous scene fills hero without overflow`,view);
    await studio.waitFor({state:'hidden'});
    check(`handoff ${width}: original shopping link receives focus`,await p.locator('[data-home-shop]').evaluate(a=>a===document.activeElement));
    await p.reload();check(`return ${width}: settled`,!(await studio.isVisible()));
    await ctx.close();
  }
  for (const action of ['skip','scroll','next','failure','slow','reduced','nojs']) {
    const ctx = await context({width:360,height:640},{reducedMotion:action==='reduced'?'reduce':'no-preference',javaScriptEnabled:action!=='nojs'});
    if (action==='failure') await ctx.route('**/bouquet-volume-*.webp',route=>route.abort());
    if (action==='slow') await ctx.route('**/bouquet-volume-*.webp',async route=>{await new Promise(r=>setTimeout(r,4900));await route.abort().catch(()=>{});});
    const p=await ctx.newPage();await p.goto(base,{waitUntil:'domcontentloaded'});
    if (action==='skip') await p.locator('[data-skip]').tap();
    if (action==='scroll') {await p.locator('[data-explore]').tap();await p.evaluate(()=>scrollTo({top:innerHeight*2,behavior:'instant'}));}
    if (action==='next') await p.locator('[data-hero-next]').tap();
    await p.locator('[data-studio]').waitFor({state:'hidden',timeout:7000});
    const target=action==='next'?p.locator('[data-hero-slide]').nth(1):p.locator('[data-home-shop]');
    check(`${action}: shopping available`,await target.isVisible());
    if(action==='nojs') {
      const links=await Promise.all(['[data-home-shop]','[data-home-bengaluru]'].map(x=>p.locator(x).boundingBox()));
      check('no JS: qualified delivery and bouquet links above the fold',links.every(r=>r && r.y+r.height<=640));
    }
    await ctx.close();
  }
  // 4b. Where the settled petal rests: the turned artwork and its contact
  // shadow at least 12px clear of "View all", clear of the heading and the
  // line under it, inside the section (phones: in the top padding).
  for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const ctx = await context(viewport, { reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    const rest = await page.evaluate(() => {
      const petal = document.querySelector('[data-bq-petal]');
      const a = petal.querySelector('.bq-petal__img').getBoundingClientRect();
      const s = petal.querySelector('.bq-petal__shadow').getBoundingClientRect();
      const p = { left: Math.min(a.left, s.left), right: Math.max(a.right, s.right), top: Math.min(a.top, s.top), bottom: Math.max(a.bottom, s.bottom) };
      const gap = (r) => Math.max(r.left - p.right, p.left - r.right, r.top - p.bottom, p.top - r.bottom);
      const sec = document.getElementById('bouquets').getBoundingClientRect();
      const head = document.querySelector('#bouquets .chapter__head').getBoundingClientRect();
      return { state: petal.dataset.state, link: Math.round(gap(document.querySelector('[data-all-bouquets-link]').getBoundingClientRect())), heading: Math.round(gap(document.getElementById('bouquets-title').getBoundingClientRect())), lede: Math.round(gap(document.querySelector('#bouquets .chapter__lede').getBoundingClientRect())), inside: p.top >= sec.top && p.left >= sec.left && p.right <= sec.right, inPadding: p.bottom <= head.top };
    });
    check(`settled petal ${viewport.width}: ≥12px clear of View all (artwork and shadow), clear of the heading and lede, inside the section${viewport.width < 900 ? ', in the top padding' : ''}`,
      rest.state === 'settled' && rest.link >= 12 && rest.heading >= 0 && rest.lede >= 0 && rest.inside && (viewport.width >= 900 || rest.inPadding), JSON.stringify(rest));
    await ctx.close();
  }

} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`${results.length - failed.length}/${results.length} petal checks passed on ${base}`);
process.exit(failed.length ? 1 : 0);
