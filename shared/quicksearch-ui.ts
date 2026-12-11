import { i18n } from '#i18n';
import { browser } from 'wxt/browser';
import { track } from './analytics';
import { icon, type FaName } from './icons';
import { parseOpenSearch, type WikiHit } from './quicksearch';
import { wikiLanguageItem } from './settings';
import { normLang } from './wikilang';

/**
 * Ctrl/Cmd+K: one search box for the wiki, the mod DB and the forum, on every subdomain.
 * Wiki titles come from opensearch, mods from the mod DB list page (parsed here,
 * fetched by the background: no CORS there); the forum gets a link to its own search.
 */

type Item = { href: string; title: string; sub?: string; icon: FaName; img?: string; source: 'wiki' | 'mods' | 'forum' | 'link'; badge?: string };

const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;

let dialog: HTMLDivElement | null = null;

export function addQuickSearch() {
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (dialog) close();
    else open();
  }, true);
}

async function ask(source: 'wiki' | 'mods', q: string): Promise<string> {
  try {
    const res = (await browser.runtime.sendMessage({ type: 'vse:qs', source, q })) as { body?: string } | undefined;
    return res?.body ?? '';
  } catch {
    return '';
  }
}

function parseMods(html: string, limit = 6): Item[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out: Item[] = [];
  for (const card of doc.querySelectorAll('.mods .mod')) {
    const title = card.querySelector('h4')?.textContent?.trim();
    const link = card.querySelector<HTMLAnchorElement>('.moddesc a[href^="/"]:not([href*="#"])') ?? card.querySelector<HTMLAnchorElement>('a[href^="/"]');
    if (!title || !link) continue;
    const img = card.querySelector<HTMLImageElement>(':scope > a > img')?.getAttribute('src') ?? undefined;
    out.push({
      href: new URL(link.getAttribute('href')!, 'https://mods.vintagestory.at/').href,
      title,
      sub: card.querySelector('.moddesc a p')?.textContent?.trim() || undefined,
      icon: 'puzzle-piece',
      img: img && /^https:\/\/moddbcdn\.vintagestory\.at\//.test(img) ? img : undefined,
      source: 'mods',
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function preferredWikiLang(): Promise<string | null> {
  const stored = (await wikiLanguageItem.getValue()).lang;
  if (stored) return stored;
  if (location.hostname === 'wiki.vintagestory.at') return normLang(document.documentElement.lang);
  return normLang(navigator.language);
}

const quickLinks = (): Item[] => [
  { href: 'https://mods.vintagestory.at/list/mod', title: i18n.t('qs.linkMods'), icon: 'cubes', source: 'link' },
  { href: 'https://wiki.vintagestory.at/', title: i18n.t('qs.linkWiki'), icon: 'book', source: 'link' },
  { href: 'https://www.vintagestory.at/forums/', title: i18n.t('qs.linkForum'), icon: 'comments-o', source: 'link' },
  { href: 'https://wiki.vintagestory.at/Special:MyLanguage/Version_history', title: i18n.t('qs.linkVersions'), icon: 'history', source: 'link' },
  { href: 'https://account.vintagestory.at/', title: i18n.t('qs.linkAccount'), icon: 'user', source: 'link' },
];

function open() {
  track('quick_search_opened');
  const prevFocus = document.activeElement as HTMLElement | null;

  const root = document.createElement('div');
  root.className = 'vse-qs';
  root.dataset.vseInjected = '';
  const panel = document.createElement('div');
  panel.className = 'vse-qs-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', i18n.t('qs.title'));

  const bar = document.createElement('div');
  bar.className = 'vse-qs-bar';
  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'vse-qs-input';
  input.placeholder = i18n.t('qs.placeholder');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'vse-qs-list');
  const esc = document.createElement('span');
  esc.className = 'vse-kbd';
  esc.textContent = 'Esc';
  bar.append(icon('search', 16), input, esc);

  const list = document.createElement('div');
  list.className = 'vse-qs-list';
  list.id = 'vse-qs-list';
  list.setAttribute('role', 'listbox');

  const foot = document.createElement('div');
  foot.className = 'vse-qs-foot';
  foot.textContent = i18n.t('qs.hint');

  panel.append(bar, list, foot);
  root.append(panel);
  document.body.append(root);
  dialog = root;

  let items: HTMLAnchorElement[] = [];
  let active = 0;
  let seq = 0;
  let timer: number | undefined;

  const setActive = (i: number) => {
    if (!items.length) return;
    active = (i + items.length) % items.length;
    items.forEach((a, n) => a.setAttribute('aria-selected', String(n === active)));
    items[active]!.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', items[active]!.id);
  };

  const render = (groups: { label: string; items: Item[]; note?: string }[]) => {
    list.replaceChildren();
    items = [];
    for (const g of groups) {
      if (!g.items.length && !g.note) continue;
      const label = document.createElement('div');
      label.className = 'vse-qs-group';
      label.textContent = g.label;
      list.append(label);
      if (g.note) {
        const note = document.createElement('div');
        note.className = 'vse-qs-note';
        note.textContent = g.note;
        list.append(note);
      }
      for (const it of g.items) {
        const a = document.createElement('a');
        a.className = 'vse-qs-item';
        a.href = it.href;
        a.id = `vse-qs-${items.length}`;
        a.setAttribute('role', 'option');
        const ico = document.createElement('span');
        ico.className = 'vse-qs-ico';
        if (it.img) {
          const img = document.createElement('img');
          img.src = it.img;
          img.alt = '';
          img.addEventListener('error', () => img.replaceWith(icon(it.icon, 16)));
          ico.append(img);
        } else ico.append(icon(it.icon, 16));
        const text = document.createElement('span');
        text.className = 'vse-qs-text';
        const t = document.createElement('span');
        t.className = 'vse-qs-title';
        t.textContent = it.title;
        if (it.badge) {
          const b = document.createElement('span');
          b.className = 'vse-qs-badge';
          b.textContent = it.badge;
          t.append(b);
        }
        text.append(t);
        if (it.sub) {
          const s = document.createElement('span');
          s.className = 'vse-qs-sub';
          s.textContent = it.sub;
          text.append(s);
        }
        a.append(ico, text);
        const n = items.length;
        a.addEventListener('mousemove', () => { if (active !== n) setActive(n); });
        // Close after the browser has started the navigation (or opened a new tab).
        a.addEventListener('click', () => { track('quick_search_result_opened', { source: it.source }); setTimeout(() => close(false)); });
        list.append(a);
        items.push(a);
      }
    }
    setActive(0);
  };

  const search = async () => {
    const q = input.value.trim();
    const mine = ++seq;
    if (q.length < MIN_CHARS) {
      render([{ label: i18n.t('qs.groupLinks'), items: quickLinks() }]);
      return;
    }
    const enc = encodeURIComponent(q);
    const more: Item[] = [
      { href: `https://wiki.vintagestory.at/index.php?search=${enc}&fulltext=1`, title: i18n.t('qs.searchWiki', [q]), icon: 'book', source: 'link' },
      { href: `https://mods.vintagestory.at/list/mod?text=${enc}`, title: i18n.t('qs.searchMods', [q]), icon: 'cubes', source: 'link' },
      { href: `https://www.vintagestory.at/search/?q=${enc}&quick=1`, title: i18n.t('qs.searchForum', [q]), icon: 'comments-o', source: 'forum' },
    ];
    const loading = i18n.t('qs.loading');
    render([
      { label: i18n.t('qs.groupWiki'), items: [], note: loading },
      { label: i18n.t('qs.groupMods'), items: [], note: loading },
      { label: i18n.t('qs.groupMore'), items: more },
    ]);
    const [lang, wikiBody, modsBody] = await Promise.all([preferredWikiLang(), ask('wiki', q), ask('mods', q)]);
    if (mine !== seq || dialog !== root) return;
    const wiki: Item[] = parseOpenSearch(wikiBody, lang).map((h: WikiHit) => ({
      href: h.url, title: h.title, icon: 'book', source: 'wiki', badge: h.lang ?? undefined,
    }));
    const mods = parseMods(modsBody);
    const none = i18n.t('qs.none');
    render([
      { label: i18n.t('qs.groupWiki'), items: wiki, note: wiki.length ? undefined : none },
      { label: i18n.t('qs.groupMods'), items: mods, note: mods.length ? undefined : none },
      { label: i18n.t('qs.groupMore'), items: more },
    ]);
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => void search(), DEBOUNCE_MS);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') {
      const a = items[active];
      if (!a) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        track('quick_search_result_opened', { source: sourceOf(a) });
        window.open(a.href, '_blank', 'noopener');
        return;
      }
      a.click();
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    if (e.key === 'Tab') { e.preventDefault(); input.focus(); }
  });
  root.addEventListener('mousedown', (e) => { if (e.target === root) close(); });

  function close(restore = true) {
    clearTimeout(timer);
    root.remove();
    if (dialog === root) dialog = null;
    if (restore) prevFocus?.focus?.();
  }
  closeCurrent = close;

  void search();
  input.focus();
}

function sourceOf(a: HTMLAnchorElement): Item['source'] {
  const h = a.hostname;
  return h.startsWith('wiki') ? 'wiki' : h.startsWith('mods') ? 'mods' : h.startsWith('www') ? 'forum' : 'link';
}

let closeCurrent: (restore?: boolean) => void = () => {};
function close() {
  closeCurrent();
}
