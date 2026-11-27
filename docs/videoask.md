# VideoAsk setup

VideoAsk is the site's only intake. Every call-to-action button (any link with
`data-videoask`) is a normal link to the videoask's share link. When the videoask exists,
those buttons open it in a panel over the page instead, and if anything goes wrong they
still work as a normal link.

The home page has no button yet. Once the link is in, either add a button where it
should go, or turn on the floating bubble (`widget: true`, below).

## 1. Switch it on

1. In VideoAsk, open the videoask, go to **Share** and copy the share link. It looks like
   `https://www.videoask.com/fxxxxxxxx`.
2. In `src/data/site.ts`, paste it into `ph.videoAskUrl` in place of `'[VideoAsk form URL]'`.
3. Commit and push to `main`. GitHub Actions builds and deploys the site.

That's all you need to do. Until a real `https://` link is there, `videoAsk.ready` is false,
the buttons point at `#start`, the footer shows the placeholder, and no VideoAsk code
loads.

## 2. Choose how it opens

All of these settings are on the `videoAsk` object in `src/data/site.ts`.

| Setting | Values | What it does |
| --- | --- | --- |
| `mode` | `'modal'` (default) / `'link'` | `modal` opens the videoask over the page. `link` opens videoask.com in a new tab, and no VideoAsk script loads at all. |
| `modal.modalType` | `'Side'` (default) / `'Fullscreen'` | On desktop, `Side` is a 360 × 630 px panel in a corner. On screens narrower than 768 px it fills the screen except a 44 px strip at the top. `Fullscreen` covers the whole page. |
| `modal.position` | `'bottom-right'`, `'bottom-left'`, `'top-right'`, `'top-left'` | Which corner the side panel sits in. |
| `widget` | `false` (default) / `true` | Adds VideoAsk's floating bubble to every page. It loads shortly after the page settles. |
| `widgetOptions.widgetType` | `VideoThumbnailWindow`, `VideoThumbnailWindowSquare`, `VideoThumbnailWindowTall`, `VideoThumbnailSmall`, `VideoThumbnailLarge`, `VideoThumbnailExtraLarge`, `VideoThumbnailJumbo`, `CustomEmoji` | The style of the bubble. The `Window` styles show a looping, muted clip of the first question. |
| `widgetOptions.text` | text | The bubble's label. Keep it plain text, because VideoAsk inserts it as HTML. |
| `widgetOptions.backgroundColor` | hex colour | The bubble colour. VideoAsk picks black or white text to contrast with it. |
| `widgetOptions.position` | as for `modal.position` | Which corner the bubble sits in. |
| `widgetOptions.dismissible` | `true` / `false` | Whether visitors can close the bubble. |
| `widgetOptions.videoPosition` | CSS `object-position`, e.g. `'50% 30%'` | How the thumbnail video is framed. |
| `widgetOptions.widgetZIndex` | number | The bubble's stacking order. VideoAsk's own default is 999999. |

A single button can open a different videoask by naming it in the attribute, for example
`data-videoask="https://www.videoask.com/fyyyy"`.

## 3. How it behaves

- **Lazy loading.** VideoAsk's `embed.js` (about 79 KB, 18 KB gzipped) loads only when
  someone first hovers over, focuses or touches a call-to-action button. It loads once
  per page. If the widget is on, it loads when the page is idle instead.
- **Fallback.** If the script fails to load, takes longer than 6 seconds, or no longer
  offers `window.videoask.loadModal`, the click opens the share link in a new tab. If a
  popup blocker stops that, it opens in the same tab. Ctrl-click, Cmd-click, Shift-click
  and middle-click always behave like an ordinary link.
- **HTTP pages.** VideoAsk's script opens a new window instead of the panel on any
  non-HTTPS page except `localhost`. VideoAsk's help also states: "Your website must have
  a valid SSL certificate (using HTTPS://)."
- **Accessibility.** VideoAsk's panel has no dialog role, no label, no Escape key and no
  focus handling, and its close button has no accessible name. `src/scripts/videoask.ts`
  adds all of these:
  - a dialog role and label, and a title on the iframe;
  - a "Close" label on the close button, and focus moves to that button when the panel opens;
  - Escape closes the panel, and focus then returns to the button that opened it;
  - with `Fullscreen`, the rest of the page is made `inert` while the panel is open.

  One limit remains: once focus is inside VideoAsk's iframe, our page can't hear the
  Escape key, so visitors use the close button.
- **Reduced motion.** Under `prefers-reduced-motion: reduce`, the panel's and bubble's
  animations are switched off. The video inside the videoask still autoplays, because
  VideoAsk adds `autoplay=true` itself.
- **Analytics hook.** Every VideoAsk event is re-sent on the page as
  `window.addEventListener('phenom:videoask', e => e.detail.type)`. The event types are:
  - `videoask_contact_created`
  - `videoask_question_presented`
  - `videoask_question_submitted`
  - `videoask_contact_updated`
  - `videoask_submitted` (fires when the visitor finishes)

## 4. If you ever add a Content-Security-Policy

These values come from reading `embed.js`, not from a published VideoAsk list. Recheck
them after VideoAsk updates the script.

```
script-src  https://www.videoask.com https://static.videoask.com
frame-src   https://www.videoask.com
style-src   'unsafe-inline'            # embed.js injects its own <style> tag
img-src     https://www.videoask.com   # close-button icon
# only if the widget is on:
connect-src https://api.videoask.com   # fetches the first question's video URL
media-src   https://media.videoask.com # the bubble's thumbnail video
```

- `www.videoask.com/embed/embed.js` redirects (307) to `static.videoask.com/embed/embed.js`,
  which is why both hosts are listed under `script-src`.
- The panel's iframe asks for these permissions:
  `allow="camera *; microphone *; autoplay *; encrypted-media *; fullscreen *; display-capture *;"`.
- If the site ever sends a `Permissions-Policy` header, it must not deny `camera`,
  `microphone`, `autoplay`, `fullscreen` or `display-capture` to `https://www.videoask.com`.
  If it does, visitors can't record answers.
- Never place the site inside another iframe, because the camera and microphone would
  then be blocked.

## 5. How to test

1. Paste the link, then run `npm run build && npm run preview`. The preview runs on
   localhost, so the panel opens.
2. Desktop:
   - Hover over the button. In DevTools > Network you should see `embed.js` load once.
   - Click it. The panel opens and focus is on its close button.
   - Press Escape. The panel closes and focus is back on the button.
   - Cmd/Ctrl-click the button. It opens a new tab.
3. Block `static.videoask.com` in DevTools (Network > Block request URL), reload and click.
   The share link should open in a new tab.
4. Phone, on the deployed HTTPS site:
   - The panel fills the screen.
   - The camera and microphone prompts appear when you record.
   - Test iOS Safari in particular, where VideoAsk users have reported permission problems.
5. Turn on "Reduce motion" in your OS settings. The panel should appear without
   sliding in.
6. Submit a test answer and check that `videoask_submitted` arrives: run
   `addEventListener('phenom:videoask', e => console.log(e.detail))` in the console first.

## Sources

- VideoAsk Help, "Advanced embed options" (`loadEmbed`, `loadModal`, the callbacks, the
  postMessage event list):
  https://www.videoask.com/help/embed/360048142672-advanced-embed-options
- VideoAsk Help, "Embed a videoask as an iframe in a webpage" (HTTPS requirement,
  camera and microphone, mobile layout under 1024 px):
  https://app.videoask.com/help/embed/360058597472-embed-a-videoask-as-an-iframe-in-a-webpage
- VideoAsk Help, "Embed a videoask widget":
  https://www.videoask.com/help/embed/360059030911-embed-a-videoask-widget
- The embed script itself, read on 2026-11-13 (Last-Modified 19 Jun 2025). It is the
  source for the option values, the iframe `allow` string, the CSS breakpoints, the HTTP
  fallback and the lack of keyboard handling:
  https://www.videoask.com/embed/embed.js
- Typeform Community, a widget config example using `widgetType`, `position` and
  `dismissible`: https://community.typeform.com/questions/8763
