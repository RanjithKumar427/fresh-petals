import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { sourceLoader } from './source-loader.mjs';

const load = sourceLoader({ mocks: { 'src/server/services/ProductPricing.ts': { withAuthoritativePrice: (product) => product } } });
const read = (file) => readFileSync(file, 'utf8');
const json = (value) => JSON.parse(JSON.stringify(value));

test('homepage hero carousel and photo navigation', () => {
  const hero = read('src/components/home/HomeCarousel.astro');
  const markup = hero.slice(hero.indexOf('---', 3));
  // One H1 (slide 1), the others h2; slide 1 server-rendered, the others hidden until chosen.
  assert(/const Heading = index === 0 \? "h1" : "h2";/.test(hero) && /hidden=\{index > 0\}/.test(markup));
  // Only the first photograph is high priority; the others load lazily.
  assert(/loading=\{index === 0 \? "eager" : "lazy"\}/.test(markup) && /fetchpriority=\{index === 0 \? "high" : undefined\}/.test(markup));
  // The 2-hour link and its qualifier, on slide 1 only.
  assert(/\{index === 0 && \(\s*<p class="hero__express">\s*<a href="\/locations\/bengaluru#two-hour-delivery" data-home-bengaluru>Check 2-hour delivery in Bengaluru<\/a>\s*<span>Eligible orders\. Timing confirmed on WhatsApp\.<\/span>/.test(markup));
  // Manual: previous / next, labelled selectors, swipe, arrow keys; no autoplay.
  assert(/data-hero-prev/.test(markup) && /data-hero-next/.test(markup) && /aria-label=\{`Show slide \$\{index \+ 1\}: \$\{slide\.label\}`\}/.test(markup));
  assert(/pointerup/.test(hero) && /ArrowLeft/.test(hero) && /touch-action: pan-y/.test(hero) && !/setInterval|autoplay/i.test(hero.replace(/No autoplay/, '')));
  assert(/\.hero__slide\[hidden\] \{\s*display: none;/.test(hero), 'inactive slides leave the tab order');

  const index = read('src/pages/index.astro');
  const slides = [
    ['Fresh flowers, beautifully wrapped.', 'Shop bouquets', '"/categories/bouquets"'],
    ['Garlands for the wedding day.', 'Explore wedding garlands', '"/categories/garlands"'],
    ['Fresh flowers for your pooja.', 'Shop pooja flowers', 'POOJA_FLOWERS_LINK.href'],
    ['Flowers for your new car.', 'Explore car decoration', 'CAR_DECORATION_LINK.href'],
  ];
  let at = 0;
  for (const [headline, action, href] of slides) {
    const found = index.indexOf(`headline: "${headline}", action: "${action}", href: ${href}`, at);
    assert(found > at, headline);
    at = found;
  }
  assert(/slug === slug && isProductPhotograph\(product\)/.test(index), 'photographs only from public products with their own photograph');
  // Slides 1–3: the category campaign art (1672×941, already the live homepage's category imagery); car: an approved product photograph.
  for (const name of ['hero-bouquets', 'hero-garlands', 'hero-pooja']) assert(index.includes(`...campaignSlide("${name}"`), name);
  assert(/image: slideImage\(photographed\("gerbera-rose-ribbon-car-decoration"/.test(index));
  assert(/<source type="image\/avif"/.test(hero) && /<source type="image\/webp"/.test(hero));
  // Shortcuts: campaign print crops for the two categories; Subscriptions the jasmine plan's own approved photograph.
  assert(/label: "Wedding Garlands", image: campaignPrint\("hero-garlands"\)/.test(index) && /label: "Pooja Flowers", image: campaignPrint\("hero-pooja"\)/.test(index) && /"Subscriptions", photographed\("jasmine-malli-subscription"\)/.test(index));

  // Photo navigation: eight circles in order, each only while its page lists products.
  const nav = ['"Bouquets"', '"Birthday"', '"Anniversary"', '"Wedding Garlands"', '"Pooja Flowers"', '"Car Decoration"', '"Corporate Gifting"', '"Subscriptions"'];
  const start = index.indexOf('const photoNav');
  const block = index.slice(start, index.indexOf("];", start));
  const positions = nav.map((label) => block.indexOf(label));
  assert(positions.every((p, i) => p >= 0 && (i === 0 || p > positions[i - 1])), JSON.stringify(positions));
  assert(/hasOccasion\("\/occasions\/birthday"\)/.test(index) && /hasOccasion\("\/occasions\/anniversary"\)/.test(index));
  const photoNav = read('src/components/home/HomePhotoNav.astro');
  assert(/overflow-x: auto/.test(photoNav) && /alt=""/.test(photoNav) && !/<script/.test(photoNav), 'one swipeable row; each photo and label one link; no script');
  assert(/FIRST_OCCASIONS = \["\/occasions\/birthday", "\/occasions\/anniversary", "\/occasions\/wedding", "\/occasions\/housewarming"\]/.test(index));
});

test('homepage coverage, more services, FAQ and footer routes', () => {
  const coverage = read('src/components/home/HomeCoverage.astro');
  assert(/service cities across India/.test(coverage) && /confirmed on WhatsApp/.test(coverage) && /on-site work/.test(coverage) && !/2-hour|two-hour/i.test(coverage.slice(coverage.indexOf('---', 3))), 'national coverage, stated once, kept apart from the Bengaluru 2-hour offer');
  const ordering = read('src/components/home/HowOrdering.astro');
  assert(!/data-home-coverage/.test(ordering), 'coverage is not repeated in the ordering section');
  const index = read('src/pages/index.astro');
  assert(index.indexOf('<HomeCoverage') > index.indexOf('<HomeCarousel') && index.indexOf('<HomeCoverage') < index.indexOf('<RangeBouquets'));
  assert(index.indexOf('<HomeMoreServices') > index.indexOf('<RangeGarlands') && index.indexOf('<HomeMoreServices') < index.indexOf('<HowOrdering'));
  for (const title of ['"Pooja Flowers"', '"Car Decoration"', '"Corporate Gifting"', '"Flower Subscriptions"', '"Fresh Flower Decoration"']) assert(index.includes(`title: ${title}`), title);
  assert(/\.\.\.\(decorationPublished \? \[\{ href: "\/categories\/events", title: "Fresh Flower Decoration"/.test(index), 'décor only while published');
  const landing = load('src/data/seoLanding.ts');
  const today = landing.HOME_FAQS.find((faq) => /today/.test(faq.question));
  assert.equal(today.link.href, '/locations/bengaluru#two-hour-delivery');
  assert(/eligible/i.test(today.link.label) && /confirmed on WhatsApp/.test(today.answer));
  const footer = read('src/components/atelier/SiteFooter.astro');
  assert(/\{ label: "Browse flower designs", href: ALL_FLOWERS_LINK\.href \},\s*\{ label: "Browse collections", href: COLLECTIONS_LINK\.href \}/.test(footer));
});

test('homepage masthead: three links, city selector reflecting the stored choice, search, saved and basket', () => {
  const header = read('src/components/atelier/SiteHeader.astro');
  assert(/\{ label: "All collections", href: COLLECTIONS_LINK\.href \},\s*\{ label: "Occasions", href: OCCASIONS_HREF \},\s*\{ label: "Custom orders", href: CUSTOM_ORDERS_HREF \}/.test(header));
  assert(/Recipient city/.test(header) && /data-header-city/.test(header) && /cityName\(getDestination\(\)\)/.test(header) && /DESTINATION_UPDATED_EVENT, applyDestination/.test(header));
  assert(/<DestinationCity label="Recipient city" \/>/.test(header) && /href=\{LOCATIONS_PATH\} class="site-city/.test(header), 'the same selector; a link to the city list without scripts');
  assert(/href="\/saved"/.test(header) && /data-mobile-menu-open/.test(header));
});

test('homepage cards: one View bouquet action per bouquet, garland photos and codes open the design', () => {
  const bouquets = read('src/components/home/RangeBouquets.astro');
  assert(/View bouquet/.test(bouquets) && !/data-edit-add|addToCart/.test(bouquets), 'no basket button on homepage cards; the product page and header keep the basket');
  assert(/loading="lazy"/.test(bouquets) && !/fetchpriority/.test(bouquets));
  const garlands = read('src/components/home/RangeGarlands.astro');
  assert(/gl__grid/.test(garlands) && !/overflow-x: auto/.test(garlands), 'a grid, not a scrolling row');
  assert(/data-garland-code>\{design\.code\}/.test(garlands) && /loading="lazy"/.test(garlands));
  const ordering = read('src/components/home/HowOrdering.astro');
  for (const step of ['Choose a design', 'Add the recipient city', 'Confirm the quote on WhatsApp']) assert(ordering.includes(step), step);
  // The steps name the quick quote's own fields: recipient city (required), preferred date, locality or pincode; no address yet.
  assert(/Choose the recipient city \(required\)\. Add a \$\{QUOTE_BRIEF_DATE_LABEL\.toLowerCase\(\)\} and \$\{QUOTE_BRIEF_AREA_LABEL\.toLowerCase\(\)\}/.test(ordering) && /No name, phone number or full address is needed yet/.test(ordering));
  // Basket action: browse when empty, review when it holds items.
  assert(/count > 0 \? `Review your basket \(\$\{count\}\)` : "Browse collections"/.test(ordering) && /link\.href = count > 0 \? "\/cart"/.test(ordering));
  for (const href of ['/shipping', '/faqs', '/refunds', '/contact']) assert(ordering.includes(`href="${href}"`), href);
  const markup = ordering.slice(ordering.indexOf('---', 3));
  assert(!/testimonial|\brated\b|★/i.test(markup), 'no testimonial or rating: none is verified');
});

test('the scene renders on demand, pauses off-screen and cleans up', () => {
  const scene = read('src/scripts/petal-scene.ts');
  assert(!/from "three"/.test(scene), 'no 3D library for one scene');
  assert(/setVisible\(value\)/.test(scene) && /cancelAnimationFrame\(raf\)/.test(scene));
  assert(/if \(moving\) raf = requestAnimationFrame\(frame\);/.test(scene), 'frames only while something moves');
  assert(/webglcontextlost/.test(scene) && /deleteTexture/.test(scene) && /deleteProgram/.test(scene));
  assert(/powerPreference: "low-power"/.test(scene) && /Math\.min\(window\.devicePixelRatio \|\| 1, cap\)/.test(scene));
  assert(/reducedMotion \? 1 : 1 - Math\.exp/.test(scene), 'reduced motion: no tweening');
});

test('petal outline: closed at both ends, widest at one point; photographs stay upright and cover each petal', () => {
  const shape = load('src/shared/petalShape.ts');
  assert.equal(shape.petalHalfWidth(0), 0);
  assert(shape.petalHalfWidth(1) < 1e-9);
  const peak = Math.max(...Array.from({ length: 101 }, (_, i) => shape.petalHalfWidth(i / 100)));
  assert(Math.abs(peak - 1) < 1e-3);
  assert(/^M0\.5 1L/.test(shape.petalPath(20)) && shape.petalPath(20).endsWith('Z'));
  for (const theta of [shape.PETAL_SPREAD, 0, -shape.PETAL_SPREAD]) {
    const box = shape.petalPhotoBox(theta);
    assert(Math.abs(box.sx / box.sy - shape.PETAL_IMAGE_ASPECT) < 1e-9, 'the photograph keeps its aspect ratio');
    for (let i = 0; i <= 20; i++) {
      const v = i / 20;
      const w = shape.petalHalfWidth(v) * shape.PETAL_ASPECT / 2;
      for (const x of [-w, w]) {
        const X = Math.cos(theta) * x - Math.sin(theta) * v;
        const Y = Math.sin(theta) * x + Math.cos(theta) * v;
        assert(Math.abs(X - box.ox) <= box.sx / 2 + 1e-9 && Math.abs(Y - box.oy) <= box.sy / 2 + 1e-9, 'covered');
      }
    }
  }
});

test('quote-only ranges never show an amount; pooja products keep their own price wording; recurring plans are labelled', () => {
  for (const file of ['src/components/home/RangeBouquets.astro', 'src/components/home/RangeGarlands.astro', 'src/components/home/HomeCarousel.astro', 'src/components/home/HomePhotoNav.astro']) {
    assert(!/₹|formatGarlandPrice|sellingPrice/.test(read(file)), file);
  }
  assert(/QUOTE_ONLY_PRICE_LABEL/.test(read('src/components/home/RangeGarlands.astro')));
  assert(/\{product\.priceLabel\}/.test(read('src/components/home/RangeBouquets.astro')));
  const pooja = read('src/components/home/RangePooja.astro');
  assert(/\{product\.priceLabel\}/.test(pooja) && /poojaSections|sections\.map/.test(pooja));
  const guidance = load('src/data/collectionGuidance.ts');
  assert(json(guidance.POOJA_SECTIONS).some((s) => s.id === 'regular' && s.label === 'Regular deliveries'));
  // Garlands are shown by their own name and code; nothing invented about them.
  const garlands = read('src/components/home/RangeGarlands.astro');
  assert(/\{design\.code\}/.test(garlands) && /\{design\.title\}/.test(garlands) && /alt=\{design\.image\.alt\}/.test(garlands));
  assert(!/(\d+\s*(cm|inch|ft|feet|hours?|days?))|same[- ]day|rated|reviews?/i.test(garlands));
});

test('homepage metadata: national title, a real social image and truthful structured data', () => {
  const index = read('src/pages/index.astro');
  const landing = load('src/data/seoLanding.ts');
  assert.equal(landing.HOME_LANDING.title, 'Flower Delivery Across India | Bouquets & Garlands | Fresh Petals');
  assert(/title=\{HOME_LANDING\.title\}/.test(index) && /description=\{HOME_LANDING\.description\}/.test(index));
  assert(/image="\/images\/og-home\.jpg"/.test(index) && existsSync('public/images/og-home.jpg'));
  assert(/organizationNode\(Astro\.site\), websiteNode\(Astro\.site\)/.test(index) && !/Product"|AggregateRating|LocalBusiness/.test(index));
  assert(/export const prerender = true;/.test(index) && /loadOccasionMembership\(/.test(index));
  const order = ['<HomePhotoNav', '<HomeCarousel', '<RangeBouquets', 'id="home-occasion-title"', '<RangeGarlands', '<HowOrdering'].map((tag) => index.indexOf(tag));
  assert(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), JSON.stringify(order));
});

test('phones keep search beside the basket in the homepage header, at every width', () => {
  const header = read('src/components/atelier/SiteHeader.astro');
  assert(/\.site-header--home \.site-header__actions > \.site-icon:not\(\[href="\/search"\]\)/.test(header));
  assert(/\.site-header:not\(\.site-header--home\) \.site-header__actions > a\[href="\/search"\]/.test(header), 'below 375px only other pages drop search');
});

test('petal hand-over: the first WebGL frame projects every petal exactly onto the static CSS petals', () => {
  const shape = load('src/shared/petalShape.ts');
  const scene = load('src/scripts/petal-scene.ts');
  const t = Math.tan(scene.SCENE_FOV / 2);
  // Stage sizes from the hero at 390, 768, 1366 and 1440 px; the canvas is the stage plus 8% each side and 10% above.
  for (const [sw, sh] of [[358, 250], [705, 352], [694, 478], [734, 517]]) {
    const cw = sw * 1.16, ch = sh * 1.1, ox = sw * 0.08, oy = sh * 0.1;
    const H = Math.min(0.92 * sh, 0.63 * sw); // .ph__petal --h
    const layout = { height: H, baseX: ox + sw / 2, baseY: oy + sh };
    const cam = scene.handoverCamera(layout, cw, ch);
    const d = cam.eye[2], aspect = cw / ch;
    const project = (X, Y) => [cw / 2 + ((X - cam.eye[0]) / (t * d * aspect)) * (cw / 2), ch / 2 - ((Y - cam.eye[1]) / (t * d)) * (ch / 2)];
    const turns = [shape.PETAL_SPREAD, 0, -shape.PETAL_SPREAD];
    turns.forEach((theta, i) => {
      const side = i !== 1;
      const worldScale = side ? shape.PETAL_SCALE.side : shape.PETAL_SCALE.centre;
      const worldDx = (i - 1) * shape.PETAL_OFFSET;
      const cssScale = side ? 0.83 : 1; // .ph__petal--left/right --s
      const cssDx = ((i - 1) * shape.PETAL_OFFSET) / shape.PETAL_SCALE.centre * H; // --dx × --h
      for (const [lx, ly] of [[0, 1], [0, 0], [shape.PETAL_ASPECT / 2, 0.633], [-shape.PETAL_ASPECT / 2, 0.633], [0.1, 0.9]]) {
        const rx = Math.cos(theta) * lx - Math.sin(theta) * ly, ry = Math.sin(theta) * lx + Math.cos(theta) * ly;
        const [px, py] = project(worldDx + rx * worldScale, ry * worldScale);
        const cx = layout.baseX + cssDx + rx * H * cssScale, cy = layout.baseY - ry * H * cssScale;
        assert(Math.hypot(px - cx, py - cy) < 0.75, `stage ${sw}×${sh}, petal ${i}, point (${lx}, ${ly}): WebGL ${px.toFixed(1)},${py.toFixed(1)} vs CSS ${cx.toFixed(1)},${cy.toFixed(1)}`);
      }
    });
  }
});

test('preview validation: old filter links are checked as static pages plus real browser behaviour; real redirects keep their 301s', async () => {
  const pipeline = read('scripts/cloudflare/preview-pipeline.mjs');
  assert(!/occasion=birthday', \(r\) => \(r\.status === 301/.test(pipeline), 'no server 301 expected for ?occasion=');
  assert(/filter link: static collection page/.test(pipeline) && /unexpected redirect/.test(pipeline) && /onlyfreshpetals\\\.in\\\/categories\\\/bouquets"/.test(pipeline));
  assert(!/filter-query variants \(301\)/.test(pipeline) && /filter-query variants \(static 200\)/.test(pipeline));
  assert(/check\('legacy \/studio', '\/studio', \(r\) => \(r\.status === 301/.test(pipeline) && /check\('trailing slash', '\/faqs\/'/.test(pipeline));
  assert(/runBrowserChecks\(base/.test(pipeline));
  // A missing browser is a failure, never a silent pass.
  const { runBrowserChecks } = await import('../cloudflare/preview-browser.mjs');
  const results = await runBrowserChecks('http://127.0.0.1:9', { playwright: '/nonexistent/playwright-core.mjs' });
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, false);
  assert.match(results[0].evidence, /NOT executed/);
  // The preview job installs the browser driver; the production job does not run browser checks.
  const workflow = read('.github/workflows/cloudflare.yml');
  const preview = workflow.slice(workflow.indexOf('\n  preview:'), workflow.indexOf('\n  production:'));
  const production = workflow.slice(workflow.indexOf('\n  production:'));
  assert(/npm install --no-save --no-package-lock playwright-core@/.test(preview) && !/playwright/.test(production));
});

test('homepage entrance and featured petal: decorative, once per tab session, still for reduced motion and JavaScript off', () => {
  const hero = read('src/components/home/HomeCarousel.astro');
  const flags = read('src/scripts/inline/page-flags.js');
  const scene = read('src/scripts/heroEntrance.ts');
  // Slide 1 only; hidden scene hosts in the markup, the back one under the scrim,
  // the front one above it, both under the copy (static hero without scripts).
  assert(/\{index === 0 && \(\s*<div class="hero__scene" aria-hidden="true" hidden data-hero-scene>/.test(hero), 'slide 1 only; hidden back scene');
  assert(hero.indexOf('data-hero-scene>') < hero.indexOf('<div class="hero__scrim"') && hero.indexOf('data-hero-scene-front>') > hero.indexOf('<div class="hero__scrim"') && hero.indexOf('data-hero-scene-front>') < hero.indexOf('<div class="hero__copy">'), 'back scene under the scrim, front scene above it, both under the copy');
  assert(/\.hero__scene \{\s*position: absolute;\s*inset: 0;\s*pointer-events: none;/.test(hero), 'no pointer events, out of layout');
  // First-paint haze only when the entrance is due (pre-paint flag), never with reduced motion.
  assert(/if \(!window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\) \{[\s\S]*sessionStorage\.getItem\("fp-hero-entrance"\) !== "1"\) root\.classList\.add\("hero-intro"\)/.test(flags), 'haze flag set before paint, motion allowed and not yet played');
  assert(/:global\(html\.hero-intro\) \.hero__haze \{\s*display: block;\s*animation: hero-haze-clear 0\.9s ease 2\.4s forwards;/.test(hero), 'the haze clears on its own if the renderer never takes over');
  assert(/@media \(prefers-reduced-motion: reduce\) \{\s*\.hero__haze,\s*\.hero__scene \{\s*display: none !important;/.test(hero));
  // Loaded only when it will play; ends on slide change, scroll, hidden tab, landing, resize.
  assert(/await import\("\.\.\/\.\.\/scripts\/heroEntrance"\)/.test(hero), 'renderer loaded lazily');
  assert(/current = target;\s*endScene\("slide"\);/.test(hero), 'a slide change ends the scene');
  assert(/endScene\("scroll"\)/.test(hero) && /endScene\("hidden"\)/.test(hero) && /endScene\("landing"\)/.test(hero) && /endScene\("resize"\)/.test(hero));
  assert(/onBegin: \(\) => \{\s*\/\/[^\n]*\n\s*sessionFlag\(SCENE_KEY, true\);/.test(hero), 'marked played when the first frame is drawn');
  assert(/if \(!prepared \|\| !eligible\(\) \|\| performance\.now\(\) > deadline \+ 300\) return clearHaze\(\);/.test(hero), 'renderer failure or late start: static hero');
  // Renderer: bounded artwork wait, cutout occlusion aligned to the crop, 4.5 s.
  assert(/const DURATION = 4\.5;/.test(scene) && /img\.decode\(\)\.then\(\(\) => img, \(\) => null\)/.test(scene) && /resolve\(null\), ms/.test(scene));
  assert(/getComputedStyle\(image\)\.objectPosition/.test(scene) && /globalCompositeOperation = "source-in"/.test(scene), 'bouquet cutout from the photograph and its mask, mapped through object-position');
  assert(/HAZE_ALPHA = 0\.42/.test(scene) && /rgb\(250 238 228 \/ 0\.42\)/.test(hero), 'canvas haze starts exactly where the CSS haze is');
  assert(readFileSync('public/images/hero/hero-bouquets-mask-836w.webp').length < 12000, 'mask stays small');
  const bouquets = read('src/components/home/RangeBouquets.astro');
  assert(/<span class="bq-petal" aria-hidden="true" data-bq-petal>/.test(bouquets) && /src="\/images\/petals\/petal-blush\.svg" alt=""/.test(bouquets));
  assert(/const CLEAR = 12;/.test(bouquets) && /overlaps\(p, l, CLEAR\)/.test(bouquets) && /\.bq-petal__shadow/.test(bouquets), 'settled petal: turned artwork and shadow measured, 12px clear of View all, else not shown');
  assert(/const LANDING_KEY = "fp-petals-landing";/.test(bouquets) && /new CustomEvent\("fp:petals-landing"\)/.test(bouquets) && /duration: 900/.test(bouquets));
  const css = read('src/styles/home.css');
  assert(/html\.motion \.bq-petal:not\(\[data-state="landing"\]\):not\(\[data-state="settled"\]\)/.test(css), 'hidden from first paint only while a landing is still due');
  assert(/\.bq-petal \{\s*grid-area: cta;\s*position: absolute;/.test(css) && /pointer-events: none;/.test(css));
  for (const file of ['public/images/petals/petal-blush.svg', 'public/images/petals/petal-cream.svg']) assert(read(file).length < 2500, file);
});
