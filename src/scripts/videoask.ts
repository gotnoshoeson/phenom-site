// VideoAsk intake, progressively enhanced. See docs/videoask.md.
//
// Every "Start a project" link is a plain <a href=share-link target=_blank>. Links
// marked [data-videoask] open the videoask as a modal over the page instead, once:
//   - videoAsk.ready is true (a real share link is pasted into src/data/site.ts),
//   - videoAsk.mode is 'modal', and
//   - VideoAsk's embed script loaded and exposes window.videoask.loadModal.
// Otherwise the link keeps working as a link. The script is fetched on first intent
// (pointer over, focus, touch), never on page load, unless the floating widget is on.
// [data-videoask="https://..."] opens that URL instead of the configured one.
import { videoAsk } from '../data/site';

/** The two methods embed.js puts on window.videoask (help article 360048142672). */
interface VideoAskApi {
  loadModal: (config: { url: string; options?: object }, callbacks?: VideoAskCallbacks) => HTMLElement | null;
  loadEmbed: (config: { kind: 'widget'; url: string; options?: object }, callbacks?: VideoAskCallbacks) => unknown;
}
interface VideoAskCallbacks {
  onLoadModal?: (e: { element?: HTMLElement; window?: Window | null }) => void;
  onCloseModal?: () => void;
  onCloseWidget?: () => void;
  onMessage?: (data: { type: string; [k: string]: unknown }) => void;
}
declare global {
  interface Window {
    videoask?: VideoAskApi;
  }
}

const SELECTOR = '[data-videoask]';
const LOAD_TIMEOUT = 6000;

let loading: Promise<VideoAskApi | null> | null = null;
let opener: HTMLElement | null = null;
let openModal: HTMLElement | null = null;
let inerted: Element[] = [];

/** Load embed.js once; resolves null on error, timeout, or a missing API. */
function load(): Promise<VideoAskApi | null> {
  if (window.videoask?.loadModal) return Promise.resolve(window.videoask);
  if (loading) return loading;
  loading = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = videoAsk.script;
    s.async = true;
    const done = (ok: boolean) => {
      clearTimeout(timer);
      const api = ok && typeof window.videoask?.loadModal === 'function' ? window.videoask : null;
      if (!api) loading = null; // allow a later retry
      resolve(api);
    };
    const timer = setTimeout(() => done(false), LOAD_TIMEOUT);
    s.onload = () => done(true);
    s.onerror = () => {
      s.remove();
      done(false);
    };
    document.head.append(s);
    calmMotion();
  });
  return loading;
}

/**
 * embed.js animates its panel and bubble with `animation: … !important` on class
 * selectors; an id / doubled attribute selector out-ranks those under reduced motion.
 * (The video inside the iframe autoplays; that is VideoAsk's and cannot be changed.)
 */
function calmMotion() {
  if (document.getElementById('videoask-calm')) return;
  const st = document.createElement('style');
  st.id = 'videoask-calm';
  st.textContent = `@media (prefers-reduced-motion: reduce){
#videoaskModalWrapper,#videoaskModalWrapper *,
body [class*="videoask-embed__"][class*="videoask-embed__"],
body [class*="videoask-embed__"][class*="videoask-embed__"] *{animation:none!important;transition:none!important}}`;
  document.head.append(st);
}

/** Relay VideoAsk's postMessage events as a page event, for analytics later. */
const relay = (data: { type: string }) => window.dispatchEvent(new CustomEvent('phenom:videoask', { detail: data }));

/** Open in a new tab; if a popup blocker eats it (after an async wait), go same-tab. */
function fallback(url: string) {
  const w = window.open(url, '_blank', 'noopener');
  if (!w) window.location.assign(url);
}

function closeButton(wrap: HTMLElement) {
  return wrap.querySelector<HTMLButtonElement>(':scope > button');
}

function onKey(e: KeyboardEvent) {
  // Escape only reaches us while focus is on our page (e.g. the close button), not
  // inside VideoAsk's cross-origin iframe.
  if (e.key === 'Escape' && openModal) {
    e.preventDefault();
    closeButton(openModal)?.click(); // embed.js tears down and fires onCloseModal
  }
}

/** embed.js gives its panel no role, label or focus handling; add the basics. */
function dress(wrap: HTMLElement) {
  const full = videoAsk.modal.modalType === 'Fullscreen';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-label', 'Start a project with Phenom (VideoAsk)');
  if (full) {
    wrap.setAttribute('aria-modal', 'true');
    // the page behind a full-screen modal is out of reach for keyboard and screen readers
    inerted = [...document.body.children].filter((el) => el !== wrap && !el.hasAttribute('inert'));
    inerted.forEach((el) => el.setAttribute('inert', ''));
  }
  const iframe = wrap.querySelector('iframe');
  iframe?.setAttribute('title', 'VideoAsk: Start a project');
  const close = closeButton(wrap);
  if (close) {
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.querySelector('img')?.setAttribute('alt', '');
    close.focus();
  }
  document.addEventListener('keydown', onKey);
}

function onClosed() {
  document.removeEventListener('keydown', onKey);
  inerted.forEach((el) => el.removeAttribute('inert'));
  inerted = [];
  openModal = null;
  const back = opener;
  opener = null;
  if (back?.isConnected) back.focus();
}

function options() {
  return { ...videoAsk.modal };
}

async function open(a: HTMLAnchorElement) {
  const url = a.dataset.videoask?.startsWith('http') ? a.dataset.videoask : videoAsk.href;
  if (openModal?.isConnected) return;
  const api = await load();
  if (!api) return fallback(a.href || url);
  opener = a;
  try {
    const wrap = api.loadModal(
      { url, options: options() },
      {
        // on plain http (not localhost) embed.js opens a window instead; nothing to dress
        onLoadModal: ({ element }) => {
          if (element) {
            openModal = element;
            dress(element);
          }
        },
        onCloseModal: onClosed,
        onMessage: relay,
      },
    );
    if (!wrap && !openModal) opener = null;
  } catch {
    opener = null;
    fallback(a.href || url);
  }
}

function enhance() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>(`a${SELECTOR}`)];
  if (!links.length) return;
  const warm = () => void load();
  for (const a of links) {
    a.addEventListener('pointerenter', warm, { once: true, passive: true });
    a.addEventListener('focus', warm, { once: true, passive: true });
    a.addEventListener('touchstart', warm, { once: true, passive: true });
    a.addEventListener('click', (e) => {
      // new-tab / new-window clicks keep the browser's own behaviour
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      void open(a);
    });
  }
}

function mountWidget() {
  const go = async () => {
    const api = await load();
    if (!api || typeof api.loadEmbed !== 'function') return;
    try {
      api.loadEmbed(
        { kind: 'widget', url: videoAsk.href, options: { ...videoAsk.widgetOptions, ...options() } },
        {
          onMessage: relay,
          onCloseModal: onClosed,
          onLoadModal: ({ element }) => {
            if (!element) return;
            // the bubble is a <button>; it had focus (or the pointer) when it opened this
            opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            openModal = element;
            dress(element);
          },
        },
      );
    } catch {
      /* the bubble is decoration; the links still work */
    }
  };
  // after the page settles, so the bubble never competes with first paint
  if ('requestIdleCallback' in window) requestIdleCallback(() => void go(), { timeout: 4000 });
  else setTimeout(() => void go(), 2000);
}

if (videoAsk.ready) {
  if (videoAsk.mode === 'modal') enhance();
  if (videoAsk.widget) mountWidget();
}

export {};
