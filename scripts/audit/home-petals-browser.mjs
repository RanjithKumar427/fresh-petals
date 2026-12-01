// Homepage motion (HomeCarousel.astro + src/scripts/heroEntrance.ts, and
// RangeBouquets.astro): browser checks in fresh, isolated contexts. WhatsApp,
// analytics and enquiry writes (POST /api/inquiries) are intercepted.
//   node scripts/audit/home-petals-browser.mjs <base-url>
// Entrance: the first-paint haze is there before scripts run; the scene
// starts after the bouquet photograph loads, keeps the same petal field from
// arrival to settle, shows petals passing behind and in front of the bouquet,
// ends by ~4.5 s into the static hero with no layout shift (1440, 390, 320,
// no overflow at 320); the headline, Shop bouquets, the 2-hour link, the
// controls, keyboard and swipe work during playback; a slide change, a quick
// scroll or a hidden tab ends it cleanly; renderer artwork or module failure
// leaves the static hero (haze cleared, not marked played); once per tab
// session; reduced motion and JavaScript off show the static hero, and at
// 360 px with JavaScript off both links are above the fold and work.
// Featured landing: glides in once and settles, settles in place on a fast
// scroll, rests at least 12px clear of "View all".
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
const sceneState = (page) => page.evaluate(() => {
  const h = document.querySelector('[data-hero-scene]');
  const f = document.querySelector('[data-hero-scene-front]');
  const haze = document.querySelector('[data-hero-haze]');
  const cs = getComputedStyle(haze);
  // Visible on screen (not inside a hidden slide, not faded out).
  const hazeShown = haze.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && Number(cs.opacity) > 0.02;
  return { state: h.dataset.state ?? 'idle', reason: h.dataset.reason ?? null, shown: !h.hidden || !f.hidden, behind: Number(h.dataset.behind ?? -1), front: Number(h.dataset.front ?? -1), haze: hazeShown, played: sessionStorage.getItem('fp-hero-entrance'), slide: [...document.querySelectorAll('[data-hero-slide]')].findIndex((s) => !s.hidden) };
});
// A fresh context and page with the entrance playing. A slow load can skip the
// entrance (the static hero, by design); then one retry in a new context.
async function playing(viewport) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctx = await context(viewport);
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    if (await waitScene(page)) return { ctx, page, attempt };
    console.log(`  (entrance skipped on a slow load at ${viewport.width}; retrying)`);
    await ctx.close();
  }
  throw new Error('the entrance did not start in three fresh loads');
}
const waitScene = (page, timeout = 8000) => page.waitForFunction(() => document.querySelector('[data-hero-scene]')?.dataset.state === 'playing', null, { timeout, polling: 16 }).then(() => true, () => false);
const waitEnded = (page, timeout = 8000) => page.waitForFunction(() => document.querySelector('[data-hero-scene]')?.dataset.state === 'ended', null, { timeout, polling: 30 }).then(() => true, () => false);

try {
  // 1. The whole entrance at each width.
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    let ctx;
    let page;
    let firstPaint;
    let started = false;
    // A slow load can skip the entrance (static hero, by design): up to three fresh loads.
    for (let attempt = 0; attempt < 3 && !started; attempt++) {
      if (ctx) await ctx.close();
      ctx = await context(viewport);
      page = await ctx.newPage();
      // First paint: the haze is set before any script of the page runs.
      await page.goto(`${base}/`, { waitUntil: 'commit' });
      firstPaint = await page.waitForFunction(() => document.querySelector('[data-hero-haze]'), null, { timeout: 8000, polling: 'raf' }).then(() => page.evaluate(() => ({ intro: document.documentElement.classList.contains('hero-intro'), haze: getComputedStyle(document.querySelector('[data-hero-haze]')).display })));
      started = await waitScene(page);
      if (!started) console.log(`  (entrance skipped on a slow load at ${viewport.width}; retrying)`);
    }
    const t0 = Date.now();
    const playing = await sceneState(page);
    const ended = await waitEnded(page, 7000);
    const duration = (Date.now() - t0) / 1000;
    await page.waitForTimeout(500);
    const after = await sceneState(page);
    const extra = await page.evaluate(() => ({ cls: window.__cls, shifts: window.__shifts, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    check(`entrance ${viewport.width}: haze at first paint, plays, petals pass behind and in front of the bouquet, settles by ~4.5 s into the static hero`,
      firstPaint.intro && firstPaint.haze === 'block' && started && playing.played === '1' && !playing.haze && ended && after.reason === 'done' && duration < 5.4 && after.behind >= 2 && after.front >= 2 && !after.shown && !after.haze,
      `${JSON.stringify(firstPaint)} → ${duration.toFixed(2)} s → ${JSON.stringify(after)}`);
    check(`entrance ${viewport.width}: no layout shift, no horizontal overflow`, extra.cls === 0 && extra.overflow <= 0, JSON.stringify(extra));
    await ctx.close();
  }

  // 2. During playback: the links, the controls, keyboard and swipe all work.
  for (const [name, selector, target] of [['Shop bouquets', '[data-home-shop]', /\/categories\/bouquets\/?$/], ['Bengaluru 2-hour link', '[data-home-bengaluru]', /\/locations\/bengaluru\/?$/]]) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const { ctx, page } = await playing(viewport);
      await page.waitForTimeout(500);
      const onTop = await page.$eval(selector, (el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
      await Promise.all([page.waitForURL((u) => target.test(u.pathname), { timeout: 8000 }).catch(() => {}), page.click(selector)]);
      check(`during playback ${viewport.width}: ${name} is on top and opens its page`, onTop && target.test(new URL(page.url()).pathname), page.url());
      await ctx.close();
    }
  }
  {
    const { ctx, page } = await playing({ width: 1440, height: 900 });
    await page.waitForTimeout(600);
    await page.click('[data-hero-next]');
    await page.waitForTimeout(400);
    const state = await sceneState(page);
    check('during playback: the next control changes slide and ends the entrance cleanly', state.slide === 1 && state.reason === 'slide' && !state.shown && !state.haze, JSON.stringify(state));
    await ctx.close();
  }
  {
    const { ctx, page } = await playing({ width: 1440, height: 900 });
    const focus = [];
    for (let i = 0; i < 40 && focus.length < 3; i++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(() => { const a = document.activeElement; if (!a.closest('[data-home-carousel]')) return null; const o = getComputedStyle(a).outlineStyle; return `${a.getAttribute('href') ?? a.getAttribute('aria-label')}:${o}`; });
      if (f) focus.push(f);
    }
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    const state = await sceneState(page);
    check('during playback: keyboard reaches Shop bouquets, the 2-hour link and the controls with a visible ring; ArrowRight changes slide', /^\/categories\/bouquets:/.test(focus[0]) && /^\/locations\/bengaluru#two-hour-delivery:/.test(focus[1]) && /^Previous slide:/.test(focus[2]) && focus.every((f) => !f.endsWith(':none')) && state.slide === 1 && state.reason === 'slide', `${focus.join(' | ')} → slide ${state.slide}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await playing({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    const cdp = await ctx.newCDPSession(page);
    const y = await page.$eval('[data-hero-slide]', (el) => { const r = el.getBoundingClientRect(); return r.top + r.height * 0.72; });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y }] });
    for (const x of [270, 230, 190, 150]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
    const state = await sceneState(page);
    check('during playback (390): a swipe changes slide and ends the entrance cleanly', state.slide === 1 && state.reason === 'slide' && !state.shown, JSON.stringify(state));
    await ctx.close();
  }

  // 3. A quick scroll and a hidden tab end it cleanly; it does not restart.
  {
    const { ctx, page } = await playing({ width: 390, height: 844 });
    await page.waitForTimeout(700);
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(450);
    const ended = await sceneState(page);
    await page.mouse.wheel(0, -2000);
    await page.waitForTimeout(800);
    const back = await sceneState(page);
    check('quick scroll during playback: the entrance ends cleanly (faded out) and does not restart', ended.reason === 'scroll' && !ended.shown && !ended.haze && back.state === 'ended' && !back.shown, `${JSON.stringify(ended)} → ${JSON.stringify(back)}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await playing({ width: 1440, height: 900 });
    await page.waitForTimeout(500);
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(400);
    const state = await sceneState(page);
    check('tab hidden during playback: rendering stops and the entrance ends', state.reason === 'hidden' && !state.shown, JSON.stringify(state));
    await ctx.close();
  }

  // 4. Renderer failure: the static hero, haze cleared, not marked played.
  for (const [name, pattern] of [['mask artwork fails', /hero-bouquets-mask-836w\.webp$/], ['renderer module fails', /\/_astro\/heroEntrance[^/]*\.js$/]]) {
    const ctx = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    await page.route(pattern, (route) => route.abort());
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await page.waitForTimeout(1600);
    const state = await sceneState(page);
    check(`${name}: static hero, the haze clears, not marked played`, !state.shown && !state.haze && state.played === null && state.state !== 'playing', JSON.stringify(state));
    await ctx.close();
  }

  // 5. JavaScript off at 360: both links above the fold and working; no haze.
  {
    const ctx = await context({ width: 360, height: 640 }, { javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    const fold = await page.evaluate(() => ({ h: innerHeight, links: ['[data-home-shop]', '[data-home-bengaluru]'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { q, bottom: Math.round(r.bottom), visible: r.width > 0 && r.bottom <= innerHeight }; }), haze: getComputedStyle(document.querySelector('[data-hero-haze]')).display, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    await Promise.all([page.waitForURL(/\/categories\/bouquets\/?$/, { timeout: 8000 }).catch(() => {}), page.click('[data-home-shop]')]);
    const shopOk = /\/categories\/bouquets\/?$/.test(new URL(page.url()).pathname);
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await Promise.all([page.waitForURL(/\/locations\/bengaluru/, { timeout: 8000 }).catch(() => {}), page.click('[data-home-bengaluru]')]);
    const bengaluruOk = /\/locations\/bengaluru\/?$/.test(new URL(page.url()).pathname) && new URL(page.url()).hash === '#two-hour-delivery';
    check('JavaScript off at 360: Shop bouquets and the 2-hour link are above the fold and work; static hero, no overflow', fold.links.every((l) => l.visible) && fold.haze === 'none' && fold.overflow <= 0 && shopOk && bengaluruOk, JSON.stringify(fold));
    await ctx.close();
  }

  // 3. Leaving view clears the scene; the featured landing glides in once and settles.
  {
    const { ctx, page } = await playing({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const hiddenBefore = await page.$eval('[data-bq-petal]', (e) => getComputedStyle(e).visibility);
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; const y = document.getElementById('bouquets').getBoundingClientRect().top + scrollY - innerHeight * 0.55; scrollTo({ top: y, behavior: 'instant' }); });
    await page.waitForTimeout(150);
    // (The entrance fades out over ~0.26 s when it is interrupted.)
    const during = await page.evaluate(() => ({ hero: document.querySelector('[data-hero-scene]').dataset.state, state: document.querySelector('[data-bq-petal]').dataset.state }));
    await page.waitForTimeout(1000);
    const after = await page.$eval('[data-bq-petal]', (e) => ({ state: e.dataset.state, visibility: getComputedStyle(e).visibility, played: sessionStorage.getItem('fp-petals-landing'), heroShown: !document.querySelector('[data-hero-scene]').hidden }));
    check('leaving the hero ends the entrance; the landing (hidden until then) glides in and settles in about 0.9 s', hiddenBefore === 'hidden' && during.hero === 'ended' && during.state === 'landing' && after.state === 'settled' && after.visibility === 'visible' && after.played === '1' && !after.heroShown, `${hiddenBefore} → ${JSON.stringify(during)} → ${JSON.stringify(after)}`);
    // Repeat view in the same tab session: still hero, settled petal from the start.
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const repeat = await page.evaluate(() => ({ hero: !document.querySelector('[data-hero-scene]').hidden, haze: document.documentElement.classList.contains('hero-intro'), mask: performance.getEntriesByType('resource').some((e) => /hero-bouquets-mask/.test(e.name)), state: document.querySelector('[data-bq-petal]').dataset.state }));
    check('repeat view: still hero (no haze, renderer artwork not requested) and the settled petal', !repeat.hero && !repeat.haze && !repeat.mask && repeat.state === 'settled', JSON.stringify(repeat));
    await ctx.close();
  }
  // 4. Straight past the hero (scrolled down before it can play), and a fast scroll past the heading.
  {
    const ctx = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    // Parsed and styled (so the scroll lands where a shopper would), usually before the hero photograph has loaded.
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: document.getElementById('bouquets').getBoundingClientRect().top + scrollY - innerHeight * 0.55, behavior: 'instant' }); });
    // The page may still be loading its scripts on a remote preview: wait for the landing to begin.
    const during = await page.waitForFunction(() => document.querySelector('[data-bq-petal]')?.dataset.state, null, { timeout: 4000 }).then((h) => h.jsonValue(), () => 'none');
    await page.waitForTimeout(1200);
    const state = await page.evaluate(() => ({ heroShown: !document.querySelector('[data-hero-scene]').hidden, landing: document.querySelector('[data-bq-petal]').dataset.state }));
    check('scrolling straight past the hero: the landing still plays and settles; the entrance does not start after it', during === 'landing' && state.landing === 'settled' && !state.heroShown, `${during} → ${JSON.stringify(state)}`);
    await ctx.close();
  }
  {
    const { ctx, page } = await playing({ width: 1440, height: 900 });
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); });
    await page.waitForTimeout(400);
    const state = await page.evaluate(() => ({ hero: !document.querySelector('[data-hero-scene]').hidden, reason: document.querySelector('[data-hero-scene]').dataset.reason, landing: document.querySelector('[data-bq-petal]').dataset.state }));
    check('fast scroll to the end during the entrance: it ends cleanly and the petal settles in place', !state.hero && state.reason === 'scroll' && state.landing === 'settled', JSON.stringify(state));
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

  // 5. Reduced motion and JavaScript off: still hero, settled petal.
  {
    const ctx = await context({ width: 1440, height: 900 }, { reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await page.waitForTimeout(2000);
    const state = await page.evaluate(() => ({ hero: !document.querySelector('[data-hero-scene]').hidden, haze: getComputedStyle(document.querySelector('[data-hero-haze]')).display, intro: document.documentElement.classList.contains('hero-intro'), requested: performance.getEntriesByType('resource').filter((e) => /hero-bouquets-mask|heroEntrance|petal-cream/.test(e.name)).length, landing: document.querySelector('[data-bq-petal]').dataset.state, visibility: getComputedStyle(document.querySelector('[data-bq-petal]')).visibility }));
    check('reduced motion: static hero (no haze, renderer not loaded) and the settled petal', !state.hero && state.haze === 'none' && !state.intro && state.requested === 0 && state.landing === 'settled' && state.visibility === 'visible', JSON.stringify(state));
    await ctx.close();
  }
  {
    const ctx = await context({ width: 390, height: 844 }, { javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    const state = await page.evaluate(() => ({ layerHidden: document.querySelector('[data-hero-scene]').hasAttribute('hidden'), haze: getComputedStyle(document.querySelector('[data-hero-haze]')).display, visibility: getComputedStyle(document.querySelector('[data-bq-petal]')).visibility, img: document.querySelector('[data-bq-petal] img').getAttribute('src') }));
    check('JavaScript off: static hero (no haze) and the settled petal', state.layerHidden && state.haze === 'none' && state.visibility === 'visible' && /petal-blush\.svg$/.test(state.img), JSON.stringify(state));
    await ctx.close();
  }

  // 6. Layout shift across the whole sequence (hero scene, then the landing).
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await context(viewport);
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await waitScene(page);
    await page.waitForTimeout(4800);
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: document.getElementById('bouquets').getBoundingClientRect().top + scrollY - innerHeight * 0.55, behavior: 'instant' }); });
    await page.waitForTimeout(1200);
    const { cls, shifts } = await page.evaluate(() => ({ cls: window.__cls, shifts: window.__shifts }));
    check(`layout shift ${viewport.width}: none through the entrance and the landing`, cls === 0, `CLS ${cls} ${shifts.join(' | ')}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`${results.length - failed.length}/${results.length} petal checks passed on ${base}`);
process.exit(failed.length ? 1 : 0);
