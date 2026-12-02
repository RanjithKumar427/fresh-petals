import type { createGarden } from './cuttingGarden';

export function mountStudio(slide: HTMLElement) {
  const studio = slide.querySelector<HTMLElement>('[data-studio]')!;
  const canvas = studio.querySelector<HTMLCanvasElement>('[data-garden]')!;
  const set = studio.querySelector<HTMLElement>('.set')!;
  const intro = studio.querySelector<HTMLElement>('.intro')!;
  const explore = studio.querySelector<HTMLButtonElement>('[data-explore]')!;
  const skip = studio.querySelector<HTMLButtonElement>('[data-skip]')!;
  const copy = slide.querySelector<HTMLElement>('.hero__copy')!;
  const hero = slide.querySelector<HTMLImageElement>('[data-home-hero-image]')!;
  const html = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const abort = new AbortController();
  const options = { signal: abort.signal };
  let world: ReturnType<typeof createGarden> | undefined;
  let done = false,
    requested = false,
    start: number | undefined;
  let timer = 0,
    frame = 0,
    lastDraw = 0;
  const mounted = performance.now();
  function settle() {
    if (done) return;
    done = true;
    abort.abort();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    const focus = studio.contains(document.activeElement);
    studio.hidden = true;
    copy.inert = false;
    html.classList.remove('studio-due');
    const retired = world;
    world = undefined;
    if (retired) setTimeout(() => retired.dispose(), 60);
    try {
      sessionStorage.setItem('fp-studio-visited', '1');
    } catch {}
    if (focus && !slide.hidden)
      copy.querySelector('a')?.focus({ preventScroll: true });
  }
  if (!html.classList.contains('studio-due') || motion.matches) {
    studio.hidden = true;
    return () => {};
  }
  html.classList.add('studio-mounted');
  copy.inert = true;
  function draw(now: number) {
    if (done || !world) return;
    if (requested && start === undefined) {
      start = now;
      studio.dataset.travel = 'active';
    }
    const t = start === undefined ? 0 : Math.min(1, (now - start) / 6800);
    // Hold the final projection while handing its registered silhouette to the original picture.
    const travel = Math.min(1, t / 0.91);
    const position = travel * travel * (3 - 2 * travel);
    if (requested || now - lastDraw >= 65) {
      try {
        world.draw(position, (now - mounted) / 1000);
      } catch {
        settle();
        return;
      }
      lastDraw = now;
    }
    if (travel === 1) {
      const remaining = Math.max(0, (1 - t) * 6800);
      const handoff = set.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: remaining,
        fill: 'forwards',
      });
      handoff.finished.then(settle, settle);
      return;
    }
    frame = requestAnimationFrame(draw);
  }
  function go() {
    if (done || requested) return;
    requested = true;
    intro.inert = true;
    skip.focus({ preventScroll: true });
    intro.animate(
      [
        { opacity: 1, transform: 'translateY(0)' },
        { opacity: 0, transform: 'translateY(-70px)' },
      ],
      { duration: 760, easing: 'ease-in', fill: 'forwards' },
    );
  }
  explore.addEventListener('click', go, options);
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
      if (slide.getBoundingClientRect().top < -0.2 * slide.clientHeight)
        settle();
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
      if (done) return;
      world = module.createGarden(canvas, slide, hero, {
        flower,
        leaf,
        bouquet,
        room,
      });
      clearTimeout(timer);
      draw(performance.now());
    } catch {
      settle();
    }
  }
  void prepare();
  return settle;
}
