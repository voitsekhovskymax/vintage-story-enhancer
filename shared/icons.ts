import { browser } from 'wxt/browser';
import { FA, type FaName } from './fa-map';

export type { FaName };

/** Family registered by loadIconFont(); the site's own "FontAwesome" (www) is the fallback. */
export const ICON_FONT = 'VSE FontAwesome';

let fontRequested = false;
/**
 * Registers Font Awesome 4.7 from the extension (public/fonts, web-accessible).
 * Same library www already ships, so injected icons match the site's own.
 */
export function loadIconFont() {
  if (fontRequested || !('fonts' in document)) return;
  fontRequested = true;
  const url = browser.runtime.getURL('/fonts/fontawesome-webfont.woff2');
  const face = new FontFace(ICON_FONT, `url("${url}") format("woff2")`, { display: 'block' });
  document.fonts.add(face);
  face.load().catch(() => {
    /* offline or blocked: www still has the site's FontAwesome */
  });
}

/**
 * A Font Awesome 4.7 icon as a glyph (no site CSS needed).
 * Sizes follow the style guide: 14 buttons/menus/meta, 16 navigation, 18 header and icon buttons.
 */
export function icon(name: FaName, size = 14, className = ''): HTMLElement {
  const el = document.createElement('i');
  el.className = `vse-icon ${className}`.trim();
  el.dataset.icon = name;
  el.dataset.vseInjected = ''; // removed by deactivate() when the site is switched off
  el.setAttribute('aria-hidden', 'true');
  el.style.fontSize = `${size}px`;
  el.textContent = String.fromCodePoint(FA[name]);
  return el;
}

/** Prepend an icon to an element once (idempotent). */
export function prependIcon(el: Element | null | undefined, name: FaName, size = 14) {
  if (!el || el.querySelector(':scope > .vse-icon')) return;
  el.prepend(icon(name, size));
  el.setAttribute('data-vse-has-icon', '');
}

/** Swap the glyph of an icon created by icon(). */
export function setIcon(el: HTMLElement, name: FaName) {
  el.dataset.icon = name;
  el.textContent = String.fromCodePoint(FA[name]);
}
