import type { createGarden } from './cuttingGarden';

// Homepage entrance, driven by native document scroll.
//
// While the entrance is due (html.studio-due, set before paint), the hero
// stage is sticky inside a bounded track (HomeCarousel.astro): the stage plus
// a runway of --hero-travel (560px desktop, 400px phone). Scrolling through
// the runway maps to a clamped 0–1 target; one requestAnimationFrame loop eases
// the displayed progress toward it with elapsed-time damping (~80 ms), and
// that progress drives the intro fade, the camera (through the existing
// easing) and the photo handoff. A pause holds the pose; reversing reverses it.
// Reaching the end of the runway renders the registered final pose at once and
// finishes the handoff. Scroll is only observed (passive); nothing intercepts
// input, locks the body or snaps.
//
// On completion, Skip, a carousel change, a resize, the tab being hidden or a
// renderer failure, the scene is torn down once: the runway is removed and
// only the scroll distance the visitor had already consumed inside it is
// given back (so the hero, or the catalogue below, stays exactly in view),
// with browser scroll anchoring suspended so the correction happens once. If
// the visitor is still scrolling (a fling), the layout change waits for the
// scroll to come to rest. Static hero for reduced motion, without JavaScript,
// on repeat visits in the tab session and when the assets are slow (4.5 s) or
// fail. While the artwork loads the document scrolls normally and the intro
// follows; when it is ready the scene opens at the pose for the visitor's
// current scroll position. Reaching the end of the track before then shows
// the static hero; a pending renderer never holds the visitor in the track.

const DAMPING_MS = 80;

export function mountStudio(slide: HTMLElement) {
  const studio = slide.querySelector<HTMLElement>('[data-studio]')!;
  const canvas = studio.querySelector<HTMLCanvasElement>('[data-garden]')!;
  const set = studio.querySelector<HTMLElement>('.set')!;
  const intro = studio.querySelector<HTMLElement>('.intro')!;
  const explore = studio.querySelector<HTMLButtonElement>('[data-explore]')!;
  const skip = studio.querySelector<HTMLButtonElement>('[data-skip]')!;
  const copy = slide.querySelector<HTMLElement>('.hero__copy')!;
  const hero = slide.querySelector<HTMLImageElement>('[data-home-hero-image]')!;
  const track = slide.closest<HTMLElement>('[data-hero-track]');
  const runway = track?.querySelector<HTMLElement>('[data-hero-runway]') ?? null;
  const header = document.querySelector<HTMLElement>('.site-header');
  const html = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const abort = new AbortController();
  const options = { signal: abort.signal };
  let world: ReturnType<typeof createGarden> | undefined;
  let done = false;
  let finished = false;
  let timer = 0;
  let frame = 0;
  let tween = 0;
  // Set when the visitor pressed Scroll to explore with focus on it: the button
  // fades out (inert) mid-run, so focus returns to Shop bouquets at the end.
  let handFocus = false;
  let last = 0;
  let lastDraw = 0;
  let lastScroll = 0;
  let shown = 0;
  const mounted = performance.now();

  // Where the runway starts (the scroll position at which the stage reaches
  // its sticky place under the header) and how long it is.
  const stickyTop = () => (header ? Math.max(0, header.getBoundingClientRect().height) : 0);
  const trackStart = () => (track ? track.getBoundingClientRect().top + window.scrollY - stickyTop() : 0);
  const travel = () => (runway ? runway.offsetHeight : 0);
  const target = () => {
    const length = travel();
    if (!length) return 1;
    const start = Math.max(0, trackStart());
    // On phones a short band sits between the header and the stage, so the
    // stage climbs a little before it pins. Count that climb as travel too,
    // so the very first scroll moves the camera.
    const lead = start <= 160 ? start : 0;
    return Math.min(1, Math.max(0, (window.scrollY - start + lead) / (length + lead)));
  };

  // Remove the runway, giving back only the distance already scrolled into it.
  let released = false;
  function releaseTrack() {
    if (released) return;
    released = true;
    window.removeEventListener('scroll', onRestingScroll);
    const before = window.scrollY;
    const consumed = Math.min(travel(), Math.max(0, before - trackStart()));
    const anchor = html.style.overflowAnchor;
    html.style.overflowAnchor = 'none';
    html.classList.remove('studio-due');
    if (consumed > 0) window.scrollTo({ top: Math.max(0, before - consumed), behavior: 'instant' });
    requestAnimationFrame(() => {
      html.style.overflowAnchor = anchor;
    });
  }
  // During a fling, wait for the scroll to come to rest before changing layout.
  let restTimer = 0;
  function onRestingScroll() {
    clearTimeout(restTimer);
    restTimer = window.setTimeout(releaseTrack, 140);
  }
  function releaseWhenResting() {
    if (performance.now() - lastScroll > 140) return releaseTrack();
    window.addEventListener('scroll', onRestingScroll, { passive: true });
    if ('onscrollend' in window) window.addEventListener('scrollend', releaseTrack, { once: true });
    onRestingScroll();
  }

  function settle() {
    if (done) return;
    done = true;
    abort.abort();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(tween);
    clearTimeout(timer);
    const active = document.activeElement;
    const focus = studio.contains(active) || (handFocus && (!active || active === document.body));
    studio.hidden = true;
    studio.dataset.state = finished ? 'complete' : 'ended';
    copy.inert = false;
    const retired = world;
    world = undefined;
    if (retired) setTimeout(() => retired.dispose(), 60);
    try {
      sessionStorage.setItem('fp-studio-visited', '1');
    } catch {}
    // Focus only moves if it was on a control inside the scene (now hidden).
    if (focus && !slide.hidden) copy.querySelector('a')?.focus({ preventScroll: true });
    releaseWhenResting();
  }

  if (!html.classList.contains('studio-due') || motion.matches || !track || !runway) {
    studio.hidden = true;
    html.classList.remove('studio-due');
    return () => {};
  }
  html.classList.add('studio-mounted');
  track.style.setProperty('--hero-stage-top', `${stickyTop()}px`);
  copy.inert = true;
  studio.dataset.state = 'pending';

  const smooth = (a: number, b: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // Intro: the wordmark and "Scroll to explore" lift away over the first
  // part of the run (also while the artwork is still loading).
  function renderIntro(progress: number) {
    const lift = smooth(0, 0.16, progress);
    intro.style.opacity = String(1 - lift);
    intro.style.transform = `translateY(${(-70 * lift).toFixed(1)}px)`;
    intro.inert = lift > 0.5;
  }
  function render(progress: number, now: number) {
    renderIntro(progress);
    // Camera: the existing easing, holding the final projection for the handoff.
    const travelled = Math.min(1, progress / 0.91);
    const position = travelled * travelled * (3 - 2 * travelled);
    world!.draw(position, (now - mounted) / 1000);
    // Handoff: the registered silhouette fades to the original photograph.
    set.style.opacity = String(1 - smooth(0.91, 1, progress));
    studio.dataset.travel = progress > 0 ? 'active' : 'idle';
    studio.dataset.progress = progress.toFixed(3);
  }

  function loop(now: number) {
    if (done) return;
    const goal = target();
    const dt = last ? Math.min(100, now - last) : 16;
    last = now;
    if (goal >= 1) {
      // End of the track: the registered final pose, handoff complete at once.
      // Reached while the artwork is still loading: the static hero, the
      // visitor stays where they are.
      if (world) {
        try {
          render(1, now);
        } catch {}
        finished = true;
      }
      settle();
      return;
    }
    const before = shown;
    shown += (goal - shown) * (1 - Math.exp(-dt / DAMPING_MS));
    if (Math.abs(goal - shown) < 0.0004) shown = goal;
    if (!world) {
      // Loading: the document scrolls normally and the intro follows it.
      if (shown !== before) renderIntro(shown);
      studio.dataset.progress = shown.toFixed(3);
      frame = requestAnimationFrame(loop);
      return;
    }
    // Draw on movement; at rest, a light ambient cadence for the air.
    if (shown !== before || now - lastDraw >= 65) {
      try {
        render(shown, now);
      } catch {
        settle();
        return;
      }
      lastDraw = now;
    }
    frame = requestAnimationFrame(loop);
  }

  // "Scroll to explore": the same native scroll through the track, eased;
  // any wheel, touch or key input from the visitor takes over at once.
  function explorePress() {
    if (done) return;
    cancelAnimationFrame(tween);
    handFocus = document.activeElement === explore;
    const from = window.scrollY;
    const to = Math.max(0, trackStart()) + travel();
    const duration = 2600;
    const begin = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - begin) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      window.scrollTo({ top: from + (to - from) * eased, behavior: 'instant' });
      if (t < 1 && !done) tween = requestAnimationFrame(step);
    };
    tween = requestAnimationFrame(step);
  }
  const stopTween = () => cancelAnimationFrame(tween);
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const)
    window.addEventListener(type, stopTween, { passive: true, ...options });

  explore.addEventListener('click', explorePress, options);
  skip.addEventListener('click', settle, options);
  studio.querySelector('a')!.addEventListener('click', settle, options);
  window.addEventListener('pagehide', settle, options);
  const width = slide.clientWidth;
  window.addEventListener(
    'resize',
    () => {
      if (Math.abs(slide.clientWidth - width) > 1) settle();
    },
    options,
  );
  window.addEventListener(
    'scroll',
    () => {
      lastScroll = performance.now();
    },
    { passive: true, ...options },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) settle();
    },
    options,
  );
  motion.addEventListener('change', settle, options);
  canvas.addEventListener('webglcontextlost', settle, options);

  async function load(url: string) {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  }
  async function prepare() {
    timer = window.setTimeout(settle, 4500);
    try {
      const d = canvas.dataset;
      const [module, flower, leaf, bouquet, room] = await Promise.all([
        import('./cuttingGarden'),
        load(d.flower!),
        load(d.leaf!),
        load(width < 760 ? d.phone! : d.wide!),
        load(d.room!),
        hero.decode(),
      ]);
      // Skipped, changed slide, timed out or already through the track: the
      // visitor stays where they are.
      if (done) return;
      if (target() >= 1) return settle();
      world = module.createGarden(canvas, slide, hero, { flower, leaf, bouquet, room });
      clearTimeout(timer);
      // Scrolled during loading: draw the pose for the latest scroll position
      // before the scene is shown, with no catch-up animation.
      shown = target();
      cancelAnimationFrame(frame);
      try {
        render(shown, performance.now());
      } catch {
        return settle();
      }
      studio.dataset.state = 'ready';
      lastDraw = last = performance.now();
      frame = requestAnimationFrame(loop);
    } catch {
      settle();
    }
  }
  // The loop runs from the start: while the artwork loads it follows the
  // scroll with the intro only; once ready it drives the camera.
  frame = requestAnimationFrame(loop);
  void prepare();
  return settle;
}
