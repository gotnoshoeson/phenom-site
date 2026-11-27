// Adds .is-in to every [data-reveal] element the first time it scrolls into view,
// so CSS can play a one-off entrance (the hatch sweep on the Home list). Without
// JavaScript, or with reduced motion, the content is simply there.
const els = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (reduce || !('IntersectionObserver' in window)) {
  els.forEach((el) => el.classList.add('is-in'));
} else {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -12% 0px', threshold: 0.2 },
  );
  els.forEach((el) => io.observe(el));
}
