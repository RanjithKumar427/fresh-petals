// Browser regression checks for the florist worktable entrance (driven by
// native scroll through a bounded sticky track) and the Featured landing.
// Desktop with mouse-wheel input, phones with vertical touch.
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
    // Where Featured sits on screen each frame, and how far it moves across the
    // entrance's one instant scroll correction (the runway release).
    window.__jumps = [];
    let before = null;
    const featured = () => document.querySelector('#bouquets, .chapter--bouquets');
    const remove = DOMTokenList.prototype.remove;
    DOMTokenList.prototype.remove = function (...names) {
      if (this === document.documentElement.classList && names.includes('studio-due') && this.contains('studio-due')) before = featured()?.getBoundingClientRect().top ?? null;
      return remove.apply(this, names);
    };
    const scrollTo = window.scrollTo.bind(window);
    window.scrollTo = (...args) => {
      scrollTo(...args);
      if (before !== null) { window.__jumps.push(Math.round(featured().getBoundingClientRect().top - before)); before = null; }
    };
    window.addEventListener('scroll', () => { if (before !== null && !document.documentElement.classList.contains('studio-due')) { window.__jumps.push(Math.round(featured().getBoundingClientRect().top - before)); before = null; } }, { capture: true });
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
// Entrance state, as the page reports it.
const scene = (p) => p.evaluate(() => {
  const s = document.querySelector('[data-studio]');
  const stage = document.querySelector('[data-hero-stage]').getBoundingClientRect();
  const runway = document.querySelector('[data-hero-runway]');
  return { state: s.dataset.state ?? null, progress: Number(s.dataset.progress ?? 0), hidden: s.hidden, y: Math.round(scrollY), stageTop: Math.round(stage.top), runway: runway ? runway.offsetHeight : 0, due: document.documentElement.classList.contains('studio-due'), focus: document.activeElement?.tagName, intro: Number(getComputedStyle(s.querySelector('.intro')).opacity), copyInert: document.querySelector('[data-hero-slide] .hero__copy').inert };
});
const ready = (p) => p.waitForFunction(() => document.querySelector('[data-studio]')?.dataset.state === 'ready', null, { timeout: 12000 }).then(() => true, () => false);
const settled = (p) => p.waitForFunction(() => { const s = document.querySelector('[data-studio]'); return s.hidden && !document.documentElement.classList.contains('studio-due'); }, null, { timeout: 8000 }).then(() => true, () => false);
const rest = (p) => p.evaluate(() => new Promise((done) => { let y = scrollY, still = 0; const t = setInterval(() => { if (Math.abs(scrollY - y) < 1) { if (++still >= 6) { clearInterval(t); done(); } } else { still = 0; y = scrollY; } }, 50); }));
const featuredTop = (p) => p.evaluate(() => Math.round(document.querySelector('#bouquets, .chapter--bouquets').getBoundingClientRect().top));
// Vertical touch: a real finger drag (CDP touch events, which Chrome turns into
// native scrolling; finger moving up scrolls down). Fast = short, quick strokes.
async function touchScroll(p, dy, fast = false) {
  const cdp = await p.context().newCDPSession(p);
  const strokes = fast ? Math.ceil(Math.abs(dy) / 480) : 1;
  const per = dy / strokes;
  for (let s = 0; s < strokes; s++) {
    const y0 = per > 0 ? 780 : 260;
    const steps = fast ? 4 : 12;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: y0 }] });
    for (let i = 1; i <= steps; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y: y0 - (per * i) / steps }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await cdp.detach();
}
try {
  // 1. Scroll drives the camera: desktop with the mouse wheel, phones with vertical touch.
  for (const [width, height, input] of [[1440, 900, 'wheel'], [390, 844, 'touch'], [320, 640, 'touch']]) {
    const ctx = await context({ width, height });
    const p = await ctx.newPage();
    await p.goto(base);
    const isReady = await ready(p);
    const open = await scene(p);
    const label = (await p.locator('[data-explore]').innerText()).replace(/\s+/g, ' ').trim();
    const shop = await p.locator('[data-studio-shop]').getAttribute('href');
    check(`opening ${width}: renderer ready; "Scroll to explore", Shop bouquets and Skip usable; runway ${width < 760 ? 400 : 560}px`, isReady && /^Scroll to explore/.test(label) && shop === '/categories/bouquets' && (await p.locator('[data-skip]').isVisible()) && open.runway === (width < 760 ? 400 : 560) && open.y === 0, `${label} | ${JSON.stringify(open)}`);
    await p.mouse.move(width / 2, height / 2);
    const move = (dy) => (input === 'wheel' ? p.mouse.wheel(0, dy) : touchScroll(p, dy));
    await move(50); await p.waitForTimeout(350);
    const small = await scene(p);
    await p.waitForTimeout(700);
    const pause = await scene(p);
    await move(170); await p.waitForTimeout(400);
    const deeper = await scene(p);
    await move(-120); await p.waitForTimeout(450);
    const back = await scene(p);
    check(`${width} ${input}: a small scroll advances the camera and fades the intro; a pause holds; reversing moves it back; focus untouched`,
      small.progress > 0.04 && small.intro < 1 && Math.abs(pause.progress - small.progress) < 0.006 && deeper.progress > pause.progress + 0.15 && back.progress < deeper.progress - 0.1 && back.intro <= 1 && !back.hidden && small.focus === 'BODY' && back.focus === 'BODY' && (input === 'wheel' ? small.stageTop === open.stageTop : small.stageTop >= 64 && small.stageTop <= open.stageTop),
      `small ${small.progress} pause ${pause.progress} deeper ${deeper.progress} back ${back.progress}; stage top ${small.stageTop}`);
    const mid = await p.evaluate(() => ({ set: getComputedStyle(document.querySelector('[data-studio] .set')).opacity, canvas: document.querySelector('[data-garden]').width > 0, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    check(`${width}: mid-run the scene fills the hero, no horizontal overflow`, mid.set === '1' && mid.canvas && mid.overflow <= 0, JSON.stringify(mid));
    // A fast fling past the track: completes, the runway goes once, the catalogue stays put (no jump, no gap).
    if (input === 'wheel') { for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 320); await p.waitForTimeout(12); } }
    else await touchScroll(p, 460, true);
    const done = await settled(p);
    await rest(p);
    const restTop = await featuredTop(p);
    const after = await scene(p);
    const jumps = await p.evaluate(() => window.__jumps);
    check(`${width} fling: reaches Featured flower bouquets; scene complete, track removed once, no jump or gap`, done && after.state === 'complete' && after.runway === 0 && !after.due && jumps.length <= 1 && jumps.every((j) => Math.abs(j) <= 1) && restTop < height, `release jump ${JSON.stringify(jumps)}; featured top ${restTop}; ${JSON.stringify(after)}`);
    // Back up: the settled hero for the rest of the tab session.
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(200);
    const top = await scene(p);
    await p.reload(); await p.waitForTimeout(800);
    const repeat = await scene(p);
    check(`${width}: scrolling back shows the settled hero; a repeat view is static (no track)`, top.hidden && !top.copyInert && repeat.hidden && repeat.runway === 0 && !repeat.due, `${JSON.stringify(top)} | ${JSON.stringify(repeat)}`);
    await ctx.close();
  }

  // 1b. Artwork still loading: early scrolling is ordinary scrolling (the intro
  // follows it, the entrance is not dismissed); a pause and a reversal hold;
  // when the artwork arrives the scene opens at the pose for the current
  // scroll position without another gesture. A fling through the track while
  // loading lands on the catalogue and stays there when the artwork arrives.
  for (const [width, height, input] of [[1440, 900, 'wheel'], [390, 844, 'touch']]) {
    for (const mode of ['adopt', 'fling']) {
      const ctx = await context({ width, height });
      let release;
      const held = new Promise((resolve) => { release = resolve; });
      await ctx.route('**/bouquet-volume-*.webp', async (route) => { await held; await route.continue().catch(() => {}); });
      const p = await ctx.newPage();
      await p.goto(base, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => document.querySelector('[data-studio]')?.dataset.state === 'pending', null, { timeout: 8000 });
      await p.waitForTimeout(300);
      await p.mouse.move(width / 2, height / 2);
      const move = (dy) => (input === 'wheel' ? p.mouse.wheel(0, dy) : touchScroll(p, dy));
      if (mode === 'adopt') {
        await move(40); await p.waitForTimeout(450);
        const early = await scene(p);
        await p.waitForTimeout(500);
        const paused = await scene(p);
        await move(-20); await p.waitForTimeout(400);
        const reversed = await scene(p);
        await move(30); await p.waitForTimeout(400);
        const before = await scene(p);
        check(`${width} ${input}, artwork loading: 40px of early scrolling scrolls the page and fades the intro; the entrance stays; a pause holds and a reversal goes back`,
          early.state === 'pending' && !early.hidden && early.due && early.y >= 20 && early.progress > 0.02 && early.intro < 1 && Math.abs(paused.progress - early.progress) < 0.006 && reversed.progress < paused.progress && before.progress > reversed.progress && before.state === 'pending',
          `early ${early.y}px ${early.progress} paused ${paused.progress} reversed ${reversed.progress} before ${before.progress}`);
        release();
        await ready(p);
        const adopted = await p.evaluate(() => {
          const s = document.querySelector('[data-studio]');
          const header = document.querySelector('.site-header').getBoundingClientRect().height;
          const track = document.querySelector('[data-hero-track]');
          const runway = document.querySelector('[data-hero-runway]').offsetHeight;
          const start = Math.max(0, track.getBoundingClientRect().top + scrollY - header);
          const lead = start <= 160 ? start : 0;
          const goal = Math.min(1, Math.max(0, (scrollY - start + lead) / (runway + lead)));
          return { state: s.dataset.state, progress: Number(s.dataset.progress), goal, y: Math.round(scrollY), set: getComputedStyle(s.querySelector('.set')).opacity };
        });
        check(`${width} ${input}: the artwork arrives mid-track and the scene opens at the current pose, without another gesture`, adopted.state === 'ready' && Math.abs(adopted.progress - adopted.goal) < 0.02 && adopted.goal > 0.02 && adopted.set === '1' && adopted.y === before.y, JSON.stringify(adopted));
        await p.waitForTimeout(600);
        const still = await scene(p);
        check(`${width}: after the artwork arrives the pose holds while the visitor rests`, Math.abs(still.progress - adopted.progress) < 0.01 && still.y === adopted.y, `${adopted.progress} → ${still.progress}`);
      } else {
        if (input === 'wheel') { for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 320); await p.waitForTimeout(12); } } else await touchScroll(p, 460, true);
        const done = await settled(p);
        await rest(p);
        const landed = await p.evaluate(() => ({ y: Math.round(scrollY), featured: Math.round(document.querySelector('#bouquets, .chapter--bouquets').getBoundingClientRect().top) }));
        release();
        await p.waitForTimeout(1500);
        const after = await p.evaluate(() => ({ y: Math.round(scrollY), featured: Math.round(document.querySelector('#bouquets, .chapter--bouquets').getBoundingClientRect().top), hidden: document.querySelector('[data-studio]').hidden }));
        check(`${width} ${input}: a fling through the track while loading reaches the catalogue and stays put when the artwork arrives`, done && after.hidden && after.y === landed.y && after.featured === landed.featured && landed.featured < height, `${JSON.stringify(landed)} → ${JSON.stringify(after)}`);
      }
      await ctx.close();
    }
  }

  // 1c. At the midpoint, the one "Shop bouquets" link is visible, reachable by
  // keyboard and opens the bouquet collection directly.
  for (const [width, height, input] of [[1440, 900, 'wheel'], [390, 844, 'touch']]) {
    const ctx = await context({ width, height });
    const p = await ctx.newPage();
    await p.goto(base); await ready(p);
    await p.mouse.move(width / 2, height / 2);
    for (let i = 0; i < 12; i++) {
      const s = await scene(p);
      if (s.progress >= 0.45) break;
      if (input === 'wheel') await p.mouse.wheel(0, 40); else await touchScroll(p, 40);
      await p.waitForTimeout(250);
    }
    await p.waitForTimeout(500);
    const mid = await p.evaluate(() => {
      const links = [...document.querySelectorAll('[data-studio] a, [data-hero-slide]:not([hidden]) a')].filter((a) => /Shop bouquets/.test(a.textContent) && a.getClientRects().length && !a.closest('[inert]'));
      const a = document.querySelector('[data-studio-shop]');
      const r = a.getBoundingClientRect();
      let opacity = 1; for (let e = a; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      return { progress: Number(document.querySelector('[data-studio]').dataset.progress), visibleLinks: links.length, inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, opacity, inert: !!a.closest('[inert]'), href: a.getAttribute('href') };
    });
    // In the tab sequence: from the control before it, one Tab lands on it.
    await p.evaluate(() => {
      const tabbable = [...document.querySelectorAll('a[href], button, input, select, [tabindex]')].filter((e) => e.tabIndex >= 0 && !e.closest('[inert], [hidden]') && e.getClientRects().length);
      const i = tabbable.indexOf(document.querySelector('[data-studio-shop]'));
      tabbable[i - 1]?.focus({ preventScroll: true });
    });
    await p.keyboard.press('Tab');
    const reached = await p.evaluate(() => document.activeElement?.hasAttribute('data-studio-shop') && getComputedStyle(document.activeElement).outlineStyle !== 'none');
    check(`${width} ${input}: paused at the midpoint, one "Shop bouquets" link is visible, unfaded and reachable by keyboard`, mid.progress >= 0.4 && mid.progress <= 0.75 && mid.visibleLinks === 1 && mid.inView && mid.opacity === 1 && !mid.inert && reached, JSON.stringify({ ...mid, reached }));
    await Promise.all([p.waitForURL(/\/categories\/bouquets/, { timeout: 15000 }), p.keyboard.press('Enter')]);
    check(`${width}: Enter on it opens the bouquet collection`, new URL(p.url()).pathname.replace(/\/$/, '') === '/categories/bouquets', p.url());
    await ctx.close();
  }

  // 2. Completing or skipping inside the track leaves the hero in place.
  for (const [name, width, height] of [['scroll to the end and stop', 1440, 900], ['Skip during travel', 1440, 900], ['Skip before travel', 390, 844], ['keyboard: Scroll to explore', 1440, 900]]) {
    const ctx = await context({ width, height });
    const p = await ctx.newPage();
    await p.goto(base); await ready(p);
    const open = await scene(p);
    if (name === 'scroll to the end and stop') { await p.mouse.move(700, 450); for (let i = 0; i < 7; i++) { await p.mouse.wheel(0, 80); await p.waitForTimeout(60); } }
    if (name === 'Skip during travel') { await p.mouse.move(700, 450); await p.mouse.wheel(0, 240); await p.waitForTimeout(400); await p.locator('[data-skip]').click(); }
    if (name === 'Skip before travel') await p.locator('[data-skip]').tap();
    if (name === 'keyboard: Scroll to explore') { await p.locator('[data-explore]').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(900); }
    const during = await scene(p);
    const done = await settled(p);
    await p.waitForTimeout(250);
    const after = await scene(p);
    const focusShop = await p.locator('[data-home-shop]').evaluate((a) => a === document.activeElement);
    const keyboardMoved = name !== 'keyboard: Scroll to explore' || during.progress > 0.1;
    check(`${name} (${width}): scene ends once; the hero stays in place; copy live${name.startsWith('Skip') || name.startsWith('keyboard') ? '; focus on Shop bouquets' : ''}`,
      done && keyboardMoved && after.hidden && !after.copyInert && after.runway === 0 && after.stageTop === open.stageTop && (!(name.startsWith('Skip') || name.startsWith('keyboard')) || focusShop),
      `during ${JSON.stringify({ p: during.progress, y: during.y })} → ${JSON.stringify(after)} focusShop=${focusShop}`);
    await ctx.close();
  }

  // 3. A horizontal swipe on the phone changes slide and ends the scene in place.
  {
    const ctx = await context({ width: 390, height: 844 });
    const p = await ctx.newPage();
    await p.goto(base); await ready(p);
    const open = await scene(p);
    const cdp = await ctx.newCDPSession(p);
    const y = 520;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 320, y }] });
    for (const x of [280, 230, 180, 130]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + 3 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settled(p); await p.waitForTimeout(250);
    const after = await scene(p);
    const slide = await p.evaluate(() => [...document.querySelectorAll('[data-hero-slide]')].findIndex((s) => !s.hidden));
    check('390 horizontal swipe: next slide, scene ended, hero in place, no vertical scroll', slide === 1 && after.hidden && after.runway === 0 && after.y === 0 && after.stageTop === open.stageTop, `slide ${slide} ${JSON.stringify(after)}`);
    await ctx.close();
  }

  // 4. Static hero: reduced motion, no JavaScript, failed or slow artwork (after
  // 4.5s, including while scrolled into the track); a pending renderer never holds the visitor.
  for (const action of ['next', 'failure', 'slow', 'pending', 'reduced', 'nojs']) {
    const ctx = await context({ width: 360, height: 640 }, { reducedMotion: action === 'reduced' ? 'reduce' : 'no-preference', javaScriptEnabled: action !== 'nojs' });
    if (action === 'failure') await ctx.route('**/bouquet-volume-*.webp', (route) => route.abort());
    if (action === 'slow' || action === 'pending') await ctx.route('**/bouquet-volume-*.webp', async (route) => { await new Promise((r) => setTimeout(r, 4900)); await route.abort().catch(() => {}); });
    // Without JS, wait for the stylesheet (before it applies, an unstyled div reads as display: block).
    const p = await ctx.newPage(); await p.goto(base, { waitUntil: action === 'nojs' ? 'load' : 'domcontentloaded' });
    if (action === 'next') { await ready(p); await p.locator('[data-hero-next]').tap(); }
    if (action === 'pending') { await p.waitForTimeout(500); await touchScroll(p, 150); }
    const ended = action === 'nojs' ? true : await settled(p);
    const st = action === 'nojs' ? await p.evaluate(() => ({ runway: getComputedStyle(document.querySelector('[data-hero-runway]')).display })) : await scene(p);
    const target = action === 'next' ? p.locator('[data-hero-slide]').nth(1) : p.locator('[data-home-shop]');
    check(`${action}: static hero, no track, shopping available`, ended && (action === 'nojs' ? st.runway === 'none' : st.runway === 0 && st.hidden) && (await target.isVisible()), JSON.stringify(st));
    if (action === 'nojs') {
      const links = await Promise.all(['[data-home-shop]', '[data-home-bengaluru]'].map((x) => p.locator(x).boundingBox()));
      check('no JS: qualified delivery and bouquet links above the fold', links.every((r) => r && r.y + r.height <= 640));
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
