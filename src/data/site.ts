/**
 * Single source of truth for copy and placeholders.
 * Anything in [square brackets] is a placeholder waiting for real data.
 * Search the repo for "[" in this file to find them all.
 */

export const site = {
  name: 'Phenom',
  domain: 'phenom.space',
  url: 'https://phenom.space',
  tagline: 'Phenom. Designed to be felt.',
  description:
    'Phenom is a residential design studio for ADUs, additions, and new homes in Dana Point, Laguna Beach, San Clemente, San Juan Capistrano, Laguna Niguel, Laguna Hills and Mission Viejo.',
};

/** Every call to action opens VideoAsk; this is its wording. */
export const ctaLabel = 'Begin a conversation';

/**
 * Placeholders: replace these strings with real data when it exists.
 * No email, phone, social handle or booking link: VideoAsk is the only way in.
 */
export const ph = {
  videoAskUrl: '[VideoAsk form URL]',
};

/** Corner names the VideoAsk embed script understands (it splits them on "-"). */
type VideoAskCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** Widget styles the VideoAsk embed script (embed.js) recognises. */
type VideoAskWidgetType =
  | 'VideoThumbnailSmall'
  | 'VideoThumbnailLarge'
  | 'VideoThumbnailExtraLarge'
  | 'VideoThumbnailJumbo'
  | 'VideoThumbnailWindow'
  | 'VideoThumbnailWindowSquare'
  | 'VideoThumbnailWindowTall'
  | 'CustomEmoji';

export interface VideoAskConfig {
  /** where the buttons point: the share link once real, '#start' while a placeholder */
  href: string;
  /** true once ph.videoAskUrl holds a real https link */
  ready: boolean;
  /**
   * 'modal': buttons open the videoask over the page (src/scripts/videoask.ts).
   * 'link': buttons simply open videoask.com in a new tab (no VideoAsk script loads).
   */
  mode: 'modal' | 'link';
  /** VideoAsk's embed script, loaded once on first intent (hover, focus or touch) */
  script: string;
  /** how the modal sits: 'Side' is a 360px panel in a corner (near full-screen on phones) */
  modal: { modalType: 'Side' | 'Fullscreen'; position: VideoAskCorner };
  /** the floating bubble VideoAsk can add to every page; off by default */
  widget: boolean;
  widgetOptions: {
    widgetType: VideoAskWidgetType;
    /** label on the bubble (VideoAsk inserts it as HTML, so keep it plain text) */
    text: string;
    backgroundColor: string;
    position: VideoAskCorner;
    /** whether visitors can close the bubble */
    dismissible: boolean;
    /** CSS object-position for the thumbnail video */
    videoPosition: string;
    widgetZIndex: number;
  };
}

/**
 * Every call-to-action button opens VideoAsk, the only intake. Paste the
 * videoask's share link into ph.videoAskUrl; until then the buttons point at #start
 * and the footer shows the placeholder. See docs/videoask.md.
 */
export const videoAsk: VideoAskConfig = {
  href: ph.videoAskUrl.startsWith('http') ? ph.videoAskUrl : '#start',
  ready: ph.videoAskUrl.startsWith('http'),
  mode: 'modal',
  script: 'https://www.videoask.com/embed/embed.js',
  modal: { modalType: 'Side', position: 'bottom-right' },
  widget: false,
  widgetOptions: {
    widgetType: 'VideoThumbnailWindow',
    text: 'Start a project',
    backgroundColor: '#141617',
    position: 'bottom-right',
    dismissible: true,
    videoPosition: '50% 50%',
    widgetZIndex: 999,
  },
};

/** Service area: these seven cities only. */
export const cities = [
  'Dana Point',
  'Laguna Beach',
  'San Clemente',
  'San Juan Capistrano',
  'Laguna Niguel',
  'Laguna Hills',
  'Mission Viejo',
];

// Page links for the nav and the footer's sheet index. Home is the only page for
// now; add a link here when a page is added, e.g. { href: '/work/', label: 'Work' }.
export const nav: { href: string; label: string }[] = [];
