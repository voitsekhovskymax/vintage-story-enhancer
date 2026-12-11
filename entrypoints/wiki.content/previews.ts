import { clipText, previewTitle } from '../../shared/wikipreview';
import { track } from '../../shared/analytics';

/**
 * Hover previews for article links in the page body: title, first paragraph and
 * the first infobox image, from the wiki's own parse API (section 0). The wiki
 * has TextExtracts/PageImages but no Popups extension, and PageImages misses
 * most item pages, hence `action=parse`. The API HTML is parsed inertly and
 * only plain text and a same-wiki image URL are taken from it.
 */

type Preview = { title: string; text: string; image: string | null };

const SHOW_DELAY = 450;
const SKIP_LINKS = '.new, .external, .mw-file-description, .mw-editsection a, .mw-pt-languages a, .vse-heading-link, .mw-selflink';

const cache = new Map<string, Promise<Preview | null>>();
let card: HTMLDivElement | null = null;
let timer = 0;
let active: HTMLAnchorElement | null = null;

export function addLinkPreviews() {
  const content = document.getElementById('mw-content-text');
  if (!content || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const here = previewTitle(location.href, location.href);

  const enter = (e: Event) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
    if (!a || a === active || !content.contains(a) || a.matches(SKIP_LINKS) || a.querySelector('img')) return;
    const title = previewTitle(a.getAttribute('href')!, location.href);
    if (!title || title === here) return;
    leave();
    active = a;
    // Keep the browser's own title tooltip from stacking on top of the card.
    if (a.title) {
      a.dataset.vseTitle = a.title;
      a.removeAttribute('title');
    }
    const myLanguage = /\/Special:MyLanguage\//i.test(a.getAttribute('href')!);
    timer = window.setTimeout(async () => {
      const preview = await load(title, myLanguage);
      if (preview && active === a) show(a, preview);
    }, SHOW_DELAY);
  };

  const out = (e: Event) => {
    if (!active) return;
    const to = (e as MouseEvent).relatedTarget as Node | null;
    if (to && active.contains(to)) return;
    if (e.type === 'focusout' || (e.target as Element).closest?.('a[href]') === active) leave();
  };

  content.addEventListener('mouseover', enter);
  content.addEventListener('focusin', enter);
  content.addEventListener('mouseout', out);
  content.addEventListener('focusout', out);
  window.addEventListener('scroll', leave, { capture: true, passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });
}

function leave() {
  clearTimeout(timer);
  if (active?.dataset.vseTitle !== undefined) {
    active.title = active.dataset.vseTitle;
    delete active.dataset.vseTitle;
  }
  active = null;
  card?.remove();
  card = null;
}

/** Special:MyLanguage links go to the reader's language version when one exists. */
function load(title: string, myLanguage: boolean): Promise<Preview | null> {
  const lang = document.documentElement.lang.toLowerCase();
  const localized = myLanguage && lang && lang !== 'en' ? `${title}/${lang}` : null;
  const key = localized ?? title;
  let p = cache.get(key);
  if (!p) {
    p = (localized ? fetchPreview(localized) : Promise.resolve(null)).then((r) => r ?? fetchPreview(title));
    cache.set(key, p);
  }
  return p;
}

async function fetchPreview(title: string): Promise<Preview | null> {
  const params = new URLSearchParams({
    action: 'parse', format: 'json', formatversion: '2', page: title, prop: 'text|displaytitle',
    section: '0', redirects: '1', disablelimitreport: '1', disableeditsection: '1', disabletoc: '1',
  });
  try {
    const res = await fetch(`${location.origin}/api.php?${params}`, { credentials: 'omit' });
    if (!res.ok) return null;
    const json = (await res.json()) as { parse?: { title: string; displaytitle?: string; text: string } };
    if (!json.parse) return null; // missingtitle etc.
    return extract(json.parse);
  } catch {
    return null;
  }
}

function extract(parse: { title: string; displaytitle?: string; text: string }): Preview | null {
  const doc = new DOMParser().parseFromString(parse.text, 'text/html');
  const img = [...doc.querySelectorAll('img')].find((i) => {
    const src = i.getAttribute('src') ?? '';
    return src.startsWith('/images/') && Number(i.getAttribute('width') ?? 0) >= 40;
  });
  doc.querySelectorAll('.mw-pt-languages, table, .noprint, style, sup.reference, .mw-empty-elt').forEach((n) => n.remove());
  const para = [...doc.querySelectorAll('p')].map((p) => p.textContent ?? '').find((t) => t.trim().length > 30);
  const title = new DOMParser().parseFromString(parse.displaytitle ?? '', 'text/html').body.textContent?.trim() || parse.title;
  if (!para && !img) return null;
  return {
    title: title.replace(/\/[a-z]{2}(-[a-z]+)?$/i, ''),
    text: para ? clipText(para, 220) : '',
    image: img ? `${location.origin}${img.getAttribute('src')}` : null,
  };
}

function show(a: HTMLAnchorElement, p: Preview) {
  track('wiki_preview_shown', undefined, { once: true });
  card?.remove();
  card = document.createElement('div');
  card.className = 'vse-wp';
  card.dataset.vseInjected = '';
  card.setAttribute('role', 'tooltip');
  if (p.image) {
    const img = document.createElement('img');
    img.className = 'vse-wp-img';
    img.src = p.image;
    img.alt = '';
    card.append(img);
  }
  const body = document.createElement('div');
  body.className = 'vse-wp-body';
  const title = document.createElement('div');
  title.className = 'vse-wp-title';
  title.textContent = p.title;
  body.append(title);
  if (p.text) {
    const text = document.createElement('p');
    text.className = 'vse-wp-text';
    text.textContent = p.text;
    body.append(text);
  }
  card.append(body);
  card.style.visibility = 'hidden';
  document.body.append(card);

  const r = a.getClientRects()[0] ?? a.getBoundingClientRect();
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const left = Math.min(Math.max(r.left, 8), vw - w - 8);
  const below = r.bottom + 8;
  const top = below + h > vh - 8 && r.top - h - 8 > 8 ? r.top - h - 8 : below;
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
  card.style.visibility = '';
}
