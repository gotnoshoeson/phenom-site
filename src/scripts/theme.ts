// Theme toggle: light (the default) <-> dark. The choice is a per-browser
// convenience; the inline head script applies it before first paint.
const KEY = 'phenom-theme';
type Mode = 'light' | 'dark';

/** The browser chrome (theme-color) follows the page's paper colour. */
const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
const syncChrome = () => {
  const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
  if (meta && paper) meta.content = paper;
};
syncChrome();

const apply = (m: Mode) => {
  document.documentElement.setAttribute('data-theme', m);
  try {
    if (m === 'light') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, m);
  } catch {
    /* storage unavailable: the choice lasts for this page only */
  }
  label();
  syncChrome();
  window.dispatchEvent(new Event('phenom:theme'));
};

const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]')];
/** the button names the mode it switches to */
function label() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  buttons.forEach((b) => b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'));
}
label();
buttons.forEach((b) => {
  b.hidden = false;
  b.addEventListener('click', () => apply(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
});
