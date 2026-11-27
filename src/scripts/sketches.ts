// Finds every <figure data-sketch>, and only when one scrolls near the viewport
// loads p5 and that sketch with a dynamic import. Sketches pause offscreen and
// when the tab is hidden. With prefers-reduced-motion nothing loads: the static
// study image stays, which is also what anyone without JavaScript sees.
import type { Controller, P5Ctor } from '../sketches/lib/core';

type Loader = () => Promise<{ mount: (P5: P5Ctor, stage: HTMLElement, opts: any) => Promise<Controller> }>;

const loaders: Record<string, Loader> = {
  sun: () => import('../sketches/sun'),
};

interface State {
  el: HTMLElement;
  visible: boolean;
  loading: boolean;
  ctl?: Controller;
}

const params = new URLSearchParams(location.search);
// ?review mounts every sketch at once (used for screenshots, see README). It only
// exists in dev and in builds made with PUBLIC_REVIEW=1; production drops it.
const REVIEW_BUILD = import.meta.env.DEV || !!import.meta.env.PUBLIC_REVIEW;
const review = REVIEW_BUILD && params.has('review');
let p5Promise: Promise<P5Ctor> | null = null;
/** set when Reduce Motion is switched on mid-visit: nothing animates from then on */
let stopped = false;
const loadP5 = () => (p5Promise ??= import('../sketches/lib/p5').then((m) => m.default as unknown as P5Ctor));

function note(el: HTMLElement, msg: string) {
  if (!review) return;
  let pre = el.querySelector<HTMLElement>('.sketch-error');
  if (!pre) {
    pre = document.createElement('pre');
    pre.className = 'sketch-error';
    el.append(pre);
  }
  pre.textContent += msg + ' ';
}

async function start(s: State) {
  s.loading = true;
  const el = s.el;
  note(el, 'start');
  const name = el.dataset.sketch ?? '';
  const loader = loaders[name];
  const stage = el.querySelector<HTMLElement>('[data-stage]');
  if (!loader || !stage) {
    // a misconfigured figure: say it is a still, and stop showing the hint
    el.dataset.state = 'static';
    s.loading = false;
    return;
  }
  el.dataset.state = 'loading';
  try {
    const { fontsReady } = await import('../sketches/lib/mask');
    const [P5, mod] = await Promise.all([loadP5(), loader(), fontsReady()]);
    note(el, 'loaded');
    const opts = JSON.parse(el.dataset.opts || '{}');
    s.ctl = await mod.mount(P5, stage, opts);
    note(el, 'mounted');
    if (review) setTimeout(() => note(el, s.ctl?.stats() ?? ''), 3000);
    el.dataset.state = 'live';
    el.querySelectorAll<HTMLElement>('[data-live-only]').forEach((x) => (x.hidden = false));
    el.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((b) => {
      b.hidden = false;
      b.addEventListener('click', () => s.ctl?.action(b.dataset.action ?? ''));
    });
    s.ctl.setActive(s.visible && !document.hidden && !stopped);
    let w = stage.clientWidth;
    let h = stage.clientHeight;
    let timer = 0;
    new ResizeObserver(() => {
      if (Math.abs(stage.clientWidth - w) < 2 && Math.abs(stage.clientHeight - h) < 2) return;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        w = stage.clientWidth;
        h = stage.clientHeight;
        s.ctl?.resize();
      }, 180);
    }).observe(stage);
  } catch (err) {
    el.dataset.state = 'static';
    s.ctl = undefined;
    console.warn(`[sketch:${name}]`, err);
    note(el, `${(err as Error)?.message ?? err}\n${(err as Error)?.stack ?? ""}`);
  }
}

if (REVIEW_BUILD && review) {
  const log = (m: string) => {
    const pre = document.createElement('pre');
    pre.className = 'sketch-error';
    pre.textContent = m;
    document.body.prepend(pre);
  };
  document.documentElement.classList.add('review-shot');
  const theme = params.get('theme');
  if (theme === 'dark' || theme === 'light') document.documentElement.setAttribute('data-theme', theme);
  // headless Firefox screenshots never tick requestAnimationFrame; use a timer instead
  window.requestAnimationFrame = (cb: FrameRequestCallback) => window.setTimeout(() => cb(performance.now()), 16);
  setTimeout(() => {
    // report anything wider than the viewport (horizontal overflow check)
    const vw = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => el.getBoundingClientRect().right > vw + 1 && !el.closest('.sr-only'))
      .slice(0, 8)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className || ''} r=${Math.round(el.getBoundingClientRect().right)}`);
    log(`overflow@${vw}: ${wide.length ? wide.join(' | ') : 'none'}`);
  }, 2500);
  window.addEventListener('error', (e) => log(`error: ${e.message} ${e.filename}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => log(`rejection: ${e.reason?.message ?? e.reason} ${e.reason?.stack ?? ''}`));
}

/**
 * A sketch started by hand (the reduced-motion "Play study" opt-in): pause it once it
 * leaves the viewport or the tab is hidden, like the sketches that start on their own.
 */
function observeOne(s: State) {
  const update = () => s.ctl?.setActive(s.visible && !document.hidden && !stopped);
  new IntersectionObserver((entries) => {
    for (const e of entries) s.visible = e.isIntersecting;
    update();
  }).observe(s.el);
  document.addEventListener('visibilitychange', update);
  const retheme = () => requestAnimationFrame(() => s.ctl?.retheme());
  window.addEventListener('phenom:theme', retheme);
}

function init() {
  const figs = [...document.querySelectorAll<HTMLElement>('[data-sketch]')];
  if (!figs.length) return;
  const reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = reducedMQ.matches;
  const canObserve = 'IntersectionObserver' in window;
  // ?review&nosketch shows the static fallbacks, as reduced-motion visitors see them
  if ((reduced && !review) || (review && params.has('nosketch')) || !canObserve) {
    // reduced motion: keep the still image, but let anyone who wants it opt in
    if (reduced && canObserve && !params.has('nosketch')) {
      for (const el of figs) {
        const btn = el.querySelector<HTMLButtonElement>('[data-play]');
        if (!btn) continue;
        btn.hidden = false;
        btn.addEventListener('click', () => {
          btn.hidden = true;
          const s: State = { el, visible: true, loading: false };
          start(s).then(() => {
            if (s.ctl) observeOne(s);
          });
        }, { once: true });
      }
    }
    return;
  }
  for (const el of figs) el.dataset.state = 'pending';
  const states = new Map<Element, State>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const s = states.get(e.target);
        if (!s || stopped) continue;
        s.visible = e.isIntersecting;
        if (s.visible && !s.ctl && !s.loading) queue(s);
        s.ctl?.setActive(s.visible && !document.hidden);
      }
    },
    { rootMargin: '200px 0px' },
  );
  // sketches wait for the browser to go idle once (at most 1.2 s), so the still render,
  // often the page's largest image, paints before p5 starts downloading
  let idle: Promise<void> | null = null;
  const whenIdle = () => (idle ??= new Promise<void>((done) => {
    const ric = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
    if (ric) ric(() => done(), { timeout: 1200 });
    else setTimeout(done, 300);
  }));
  function queue(s: State) {
    s.loading = true;
    whenIdle().then(() => { if (!stopped) start(s); else s.loading = false; });
  }
  for (const el of figs) {
    const s: State = { el, visible: review, loading: false };
    states.set(el, s);
    io.observe(el);
    if (review) start(s);
  }

  document.addEventListener('visibilitychange', () => {
    if (stopped) return;
    for (const s of states.values()) s.ctl?.setActive(s.visible && !document.hidden);
  });
  const retheme = () => requestAnimationFrame(() => states.forEach((s) => s.ctl?.retheme()));
  window.addEventListener('phenom:theme', retheme);
  // Reduce Motion switched on mid-visit: every sketch stops on the frame it shows
  // and nothing new starts (each keeps its static render until then)
  reducedMQ.addEventListener('change', (e) => {
    if (!e.matches) return;
    stopped = true;
    io.disconnect();
    for (const s of states.values()) {
      s.ctl?.setActive(false);
      if (!s.ctl) s.el.dataset.state = 'static';
    }
  });
}

init();
