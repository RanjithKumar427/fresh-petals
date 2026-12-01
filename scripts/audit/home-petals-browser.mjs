// Rose-petal motion on the homepage (HomeCarousel.astro, RangeBouquets.astro):
// browser checks in fresh, isolated contexts (WhatsApp and analytics are
// intercepted).
//   node scripts/audit/home-petals-browser.mjs <base-url>
// Covers: the hero scene starts after the bouquet photograph loads, keeps
// clear of the headline, actions, the 2-hour panel and the controls, and is
// gone by about 2.7 s (1440, 390, 320); actions and keyboard focus work in the
// first second; a slide change, leaving view or the featured landing clears
// it; a slide change while the artwork decodes leaves it unplayed (one run in
// flight, marked played only when playback begins); a slow or failed blush
// decode never plays or marks the scene, and a later eligible view with ready
// artwork plays it exactly once; the settled petal rests
// at least 12px clear of "View all"; the landing glides in once and settles; fast scrolling settles it in
// place; repeat views, reduced motion and JavaScript off show the still hero
// and the settled petal; no horizontal overflow, no layout shift from the
// decorative layers, which are hidden from assistive technology.
import { chromium } from 'playwright-core';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!base) throw new Error('Usage: node scripts/audit/home-petals-browser.mjs <base-url>');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome' });
async function context(viewport, options = {}) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 760, hasTouch: viewport.width < 760, ...options });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(wa\.me|whatsapp\.com|google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => route.fulfill({ status: 204, body: '' }));
  await ctx.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  return ctx;
}
const heroVisible = (page) => page.evaluate(() => { const l = document.querySelector('[data-hero-petals]'); return Boolean(l && !l.hidden); });
const waitHero = (page, timeout = 8000) => page.waitForFunction(() => { const l = document.querySelector('[data-hero-petals]'); return l && !l.hidden; }, null, { timeout }).then(() => true, () => false);

// Samples every petal's box against the copy (headline glyphs, action,
// 2-hour panel) and the controls, for the length of the scene.
async function samplePaths(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const slide = document.querySelector('[data-hero-slide]');
    const rects = [];
    const title = document.querySelector('.hero__title');
    const range = document.createRange();
    range.selectNodeContents(title);
    rects.push(...[...range.getClientRects()].map((r) => ['headline', r]));
    for (const [name, q] of [['Shop bouquets', '[data-home-shop]'], ['2-hour panel', '.hero__express'], ['controls', '[data-hero-controls]']]) rects.push([name, document.querySelector(q).getBoundingClientRect()]);
    const hits = new Set();
    let maxEnd = 0;
    const start = performance.now();
    const overlap = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const tick = () => {
      const layer = document.querySelector('[data-hero-petals]');
      if (layer && !layer.hidden) {
        maxEnd = performance.now() - start;
        for (const petal of layer.querySelectorAll('[data-petal]')) {
          if (Number(getComputedStyle(petal).opacity) < 0.05) continue;
          const p = petal.getBoundingClientRect();
          const s = slide.getBoundingClientRect();
          const visible = { left: Math.max(p.left, s.left), right: Math.min(p.right, s.right), top: Math.max(p.top, s.top), bottom: Math.min(p.bottom, s.bottom) };
          if (visible.right <= visible.left || visible.bottom <= visible.top) continue;
          for (const [name, r] of rects) if (overlap(visible, r)) hits.add(name);
        }
      }
      if (performance.now() - start < 3600) requestAnimationFrame(tick);
      else resolve({ hits: [...hits], lastVisible: Math.round(maxEnd) });
    };
    requestAnimationFrame(tick);
  }));
}

try {
  // 1. The hero scene at each width: clear of the copy and controls, gone by ~2.7 s.
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    const ctx = await context(viewport);
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    const started = await waitHero(page);
    const perPetal = await page.$$eval('[data-petal]', (els) => els.filter((e) => e.getAttribute('src')).map((e) => e.getAnimations().length));
    const loadedFirst = await page.evaluate(() => { const img = document.querySelector('[data-home-hero-image]'); return img.complete && img.naturalWidth > 0; });
    const paths = started ? await samplePaths(page) : { hits: ['not started'], lastVisible: 0 };
    const petals = await page.$$eval('[data-petal]', (els) => els.filter((e) => e.getAttribute('src')).length);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`hero ${viewport.width}: starts after the photograph loads, ${viewport.width >= 760 ? 'two petals' : 'one petal'}, clear of headline, actions, 2-hour panel and controls; gone by 2.8 s; no overflow`,
      started && loadedFirst && perPetal.every((n) => n === 1) && paths.hits.length === 0 && paths.lastVisible <= 2800 && (await heroVisible(page)) === false && overflow === 0 && petals === (viewport.width >= 760 ? 2 : 1),
      `animations per petal ${JSON.stringify(perPetal)}; hits ${JSON.stringify(paths.hits)}; visible until ${paths.lastVisible} ms; overflow ${overflow}`);
    const a11y = await page.$$eval('[data-hero-petals], [data-bq-petal]', (els) => els.map((e) => [e.getAttribute('aria-hidden'), getComputedStyle(e).pointerEvents, getComputedStyle(e).position]));
    check(`hero ${viewport.width}: decorative layers hidden from assistive technology, no pointer events, out of layout`, a11y.length === 2 && a11y.every(([hidden, pe, pos]) => hidden === 'true' && pe === 'none' && pos === 'absolute'), JSON.stringify(a11y));
    await ctx.close();
  }

  // 1b. A slide change while the petal artwork is still decoding: nothing has
  // played, so the scene is not marked played and does not start on that
  // slide; it plays once, with one animation per petal, the next time slide 1
  // comes back into view.
  {
    const ctx = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    // Hold the artwork so the run is still decoding when the slide changes.
    await page.route(/\/images\/petals\/petal-(blush|cream)\.svg$/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue().catch(() => {}); });
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    const requested = await page.waitForFunction(() => { const l = document.querySelector('[data-hero-petals]'); return l.hidden && document.querySelector('[data-petal="blush"]').getAttribute('src'); }, null, { timeout: 8000, polling: 16 }).then(() => true, () => false);
    await page.locator('[data-hero-next]').click();
    await page.waitForTimeout(1200);
    const during = await page.evaluate(() => ({ slide: [...document.querySelectorAll('[data-hero-slide]')].findIndex((s) => !s.hidden), shown: !document.querySelector('[data-hero-petals]').hidden, anims: [...document.querySelectorAll('[data-petal]')].reduce((n, e) => n + e.getAnimations().length, 0), played: sessionStorage.getItem('fp-petals-hero') }));
    check('slide change while the artwork decodes: no scene on that slide, not marked played', requested && during.slide === 1 && !during.shown && during.anims === 0 && during.played === null, JSON.stringify(during));
    await page.unroute(/\/images\/petals\/petal-(blush|cream)\.svg$/);
    // Back to slide 1, out of view and back: the scene plays once, now marked.
    await page.locator('[data-hero-prev]').click();
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: innerHeight * 1.6, behavior: 'instant' }); });
    await page.waitForTimeout(250);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    const replayed = await waitHero(page, 5000);
    const after = await page.evaluate(() => ({ perPetal: [...document.querySelectorAll('[data-petal]')].map((e) => e.getAnimations().length), played: sessionStorage.getItem('fp-petals-hero') }));
    check('after an interrupted decode: plays once when slide 1 is back in view, one animation per petal, then marked played', replayed && after.played === '1' && after.perPetal.every((n) => n === 1), JSON.stringify(after));
    await ctx.close();
  }

  // 1c. Artwork readiness. A blush petal that is slow (past the bounded wait)
  // or fails to decode never plays: the layer stays hidden and the scene is
  // not marked played. A later eligible view with ready artwork plays it
  // exactly once (one animation per petal), and then not again.
  const heroState = (page) => page.evaluate(() => ({ shown: !document.querySelector('[data-hero-petals]').hidden, anims: [...document.querySelectorAll('[data-petal]')].map((e) => e.getAnimations().length), played: sessionStorage.getItem('fp-petals-hero') }));
  const awayAndBack = async (page) => {
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: innerHeight * 1.6, behavior: 'instant' }); });
    await page.waitForTimeout(250);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  };
  const blushArt = /\/images\/petals\/petal-blush\.svg$/;
  const requestedBlush = (page) => page.waitForFunction(() => document.querySelector('[data-petal="blush"]').getAttribute('src'), null, { timeout: 8000, polling: 16 }).then(() => true, () => false);
  {
    const ctx = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    await page.route(blushArt, async (route) => { await new Promise((r) => setTimeout(r, 1800)); await route.continue().catch(() => {}); });
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    const requested = await requestedBlush(page);
    await page.waitForTimeout(1200);
    const slow = await heroState(page);
    check('slow blush decode (past the 600 ms wait): layer stays hidden, not marked played', requested && !slow.shown && slow.anims.every((n) => n === 0) && slow.played === null, JSON.stringify(slow));
    // The artwork arrives; the next eligible view (slide 1 back in view) plays once.
    await page.waitForFunction(() => { const i = document.querySelector('[data-petal="blush"]'); return i.complete && i.naturalWidth > 0; }, null, { timeout: 8000 });
    await awayAndBack(page);
    const played = await waitHero(page, 5000);
    const first = await heroState(page);
    await page.waitForTimeout(3000);
    await awayAndBack(page);
    await page.waitForTimeout(1200);
    const again = await heroState(page);
    check('later eligible view with ready artwork (desktop): plays once with both petals, marked played, not again', played && first.played === '1' && first.anims.join() === '1,1' && !again.shown && again.anims.every((n) => n === 0), `${JSON.stringify(first)} → ${JSON.stringify(again)}`);
    await ctx.close();
  }
  {
    const ctx = await context({ width: 390, height: 844 });
    const page = await ctx.newPage();
    let requested = false;
    await page.route(blushArt, (route) => { requested = true; return route.abort(); });
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    // (The broken image drops its src, so the request is observed at the route.)
    await page.waitForFunction(() => document.querySelector('[data-home-hero-image]').complete, null, { timeout: 8000 });
    await page.waitForTimeout(1500);
    const failed = await heroState(page);
    check('failed blush decode: layer stays hidden, not marked played', requested && !failed.shown && failed.anims.every((n) => n === 0) && failed.played === null, JSON.stringify(failed));
    // Next page view in the same tab session, artwork available: plays exactly once.
    await page.unroute(blushArt);
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    const played = await waitHero(page, 8000);
    const first = await heroState(page);
    await page.waitForTimeout(3000);
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const repeat = await heroState(page);
    check('later page view after a failed decode (phone): plays once with the blush petal, marked played, not on the next view', played && first.played === '1' && first.anims[0] === 1 && !repeat.shown && repeat.anims.every((n) => n === 0), `${JSON.stringify(first)} → ${JSON.stringify(repeat)}`);
    await ctx.close();
  }

  // 2. First second: the three actions and keyboard focus are unaffected.
  for (const [name, selector, target] of [['Shop bouquets', '[data-home-shop]', /\/categories\/bouquets\/?$/], ['Bengaluru 2-hour link', '[data-home-bengaluru]', /\/locations\/bengaluru\/?$/], ['next slide control', '[data-hero-next]', null]]) {
    const ctx = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await waitHero(page);
    await page.waitForTimeout(600);
    const onTop = await page.$eval(selector, (el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el.contains(hit); });
    await page.locator(selector).click();
    if (target) {
      await page.waitForURL(target, { timeout: 8000 }).catch(() => {});
      check(`first second: ${name} works during the scene`, onTop && target.test(new URL(page.url()).pathname), page.url());
    } else {
      const state = await page.evaluate(() => ({ slide: [...document.querySelectorAll('[data-hero-slide]')].findIndex((s) => !s.hidden), petals: !document.querySelector('[data-hero-petals]').hidden }));
      check('first second: the next control works, and a slide change clears the petals', onTop && state.slide === 1 && !state.petals, JSON.stringify(state));
    }
    await ctx.close();
  }
  {
    const ctx = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await waitHero(page);
    await page.locator('[data-home-photo-link]').last().focus();
    const focus = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      focus.push(await page.evaluate(() => { const a = document.activeElement; return `${a.getAttribute('href') ?? a.getAttribute('aria-label')}:${getComputedStyle(a).outlineStyle}`; }));
    }
    check('first second: keyboard focus reaches Shop bouquets, the 2-hour link and the controls with a visible ring', /^\/categories\/bouquets:/.test(focus[0]) && /^\/locations\/bengaluru#two-hour-delivery:/.test(focus[1]) && /^Previous slide:/.test(focus[2]) && focus.every((f) => !f.endsWith(':none')), focus.join(' | '));
    await ctx.close();
  }

  // 3. Leaving view clears the scene; the featured landing glides in once and settles.
  {
    const ctx = await context({ width: 390, height: 844 });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await waitHero(page);
    await page.waitForTimeout(400);
    const hiddenBefore = await page.$eval('[data-bq-petal]', (e) => getComputedStyle(e).visibility);
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; const y = document.getElementById('bouquets').getBoundingClientRect().top + scrollY - innerHeight * 0.55; scrollTo({ top: y, behavior: 'instant' }); });
    await page.waitForTimeout(150);
    const during = await page.evaluate(() => ({ hero: !document.querySelector('[data-hero-petals]').hidden, state: document.querySelector('[data-bq-petal]').dataset.state }));
    await page.waitForTimeout(1000);
    const after = await page.$eval('[data-bq-petal]', (e) => ({ state: e.dataset.state, visibility: getComputedStyle(e).visibility, played: sessionStorage.getItem('fp-petals-landing') }));
    check('leaving the hero clears it; the landing (hidden until then) glides in and settles in about 0.9 s', hiddenBefore === 'hidden' && !during.hero && during.state === 'landing' && after.state === 'settled' && after.visibility === 'visible' && after.played === '1', `${hiddenBefore} → ${JSON.stringify(during)} → ${JSON.stringify(after)}`);
    // Repeat view in the same tab session: still hero, settled petal from the start.
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const repeat = await page.evaluate(() => ({ hero: !document.querySelector('[data-hero-petals]').hidden, src: document.querySelector('[data-petal]').getAttribute('src'), state: document.querySelector('[data-bq-petal]').dataset.state }));
    check('repeat view: still hero (petal artwork not even requested) and the settled petal', !repeat.hero && !repeat.src && repeat.state === 'settled', JSON.stringify(repeat));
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
    const state = await page.evaluate(() => ({ heroShown: !document.querySelector('[data-hero-petals]').hidden, landing: document.querySelector('[data-bq-petal]').dataset.state }));
    check('scrolling straight past the hero: the landing still plays and settles; the hero scene does not start after it', during === 'landing' && state.landing === 'settled' && !state.heroShown, `${during} → ${JSON.stringify(state)}`);
    await ctx.close();
  }
  {
    const ctx = await context({ width: 1440, height: 900 });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await waitHero(page);
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); });
    await page.waitForTimeout(400);
    const state = await page.evaluate(() => ({ hero: !document.querySelector('[data-hero-petals]').hidden, landing: document.querySelector('[data-bq-petal]').dataset.state }));
    check('fast scroll to the end: the hero clears and the petal settles in place', !state.hero && state.landing === 'settled', JSON.stringify(state));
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
    const state = await page.evaluate(() => ({ hero: !document.querySelector('[data-hero-petals]').hidden, landing: document.querySelector('[data-bq-petal]').dataset.state, visibility: getComputedStyle(document.querySelector('[data-bq-petal]')).visibility }));
    check('reduced motion: still hero and the settled petal', !state.hero && state.landing === 'settled' && state.visibility === 'visible', JSON.stringify(state));
    await ctx.close();
  }
  {
    const ctx = await context({ width: 390, height: 844 }, { javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    const state = await page.evaluate(() => ({ layerHidden: document.querySelector('[data-hero-petals]').hasAttribute('hidden'), visibility: getComputedStyle(document.querySelector('[data-bq-petal]')).visibility, img: document.querySelector('[data-bq-petal] img').getAttribute('src') }));
    check('JavaScript off: still hero and the settled petal', state.layerHidden && state.visibility === 'visible' && /petal-blush\.svg$/.test(state.img), JSON.stringify(state));
    await ctx.close();
  }

  // 6. Layout shift across the whole sequence (hero scene, then the landing).
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await context(viewport);
    const page = await ctx.newPage();
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await waitHero(page);
    await page.waitForTimeout(2900);
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: document.getElementById('bouquets').getBoundingClientRect().top + scrollY - innerHeight * 0.55, behavior: 'instant' }); });
    await page.waitForTimeout(1200);
    const cls = await page.evaluate(() => window.__cls);
    check(`layout shift ${viewport.width}: none through the hero scene and the landing`, cls === 0, `CLS ${cls}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`${results.length - failed.length}/${results.length} petal checks passed on ${base}`);
process.exit(failed.length ? 1 : 0);
