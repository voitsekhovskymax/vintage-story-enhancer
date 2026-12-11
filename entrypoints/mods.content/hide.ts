import { i18n } from '#i18n';
import { track } from '../../shared/analytics';
import {
  assetIdOf, hiddenReason, isStale, toggleAuthor, toggleMod, type AuthorMods, type Card, type Hidden, type HiddenMod,
} from '../../shared/hidden';
import { icon } from '../../shared/icons';
import { authorModsItem, hiddenItem } from '../../shared/settings';
import { readModDoc } from './mod-resolve';

/**
 * Hide mods and authors: on /list/mod and the home page's "Latest 10 Mods" hidden
 * cards disappear behind a "N hidden · Show" chip. Mod pages get "Hide this mod"
 * and a button after the first author. Followed mods and own contributions stay.
 */

let hidden: Hidden = { mods: [], authors: [] };
let authorMods: AuthorMods = {};
let shown = false;
const renders = new Set<() => void>();
const rerender = () => renders.forEach((fn) => fn());

export async function addHiding() {
  [hidden, authorMods] = await Promise.all([hiddenItem.getValue(), authorModsItem.getValue()]);
  hiddenItem.watch((v) => { hidden = v ?? { mods: [], authors: [] }; void refreshAuthors().then(rerender); rerender(); });
  authorModsItem.watch((v) => { authorMods = v ?? {}; rerender(); });
  void refreshAuthors();
  filterList();
  filterHomeLatest();
  addPageControls();
}

async function saveHidden(next: Hidden) {
  hidden = next;
  rerender();
  await hiddenItem.setValue(next);
}

/** Loads (or refreshes) the mod lists of hidden authors, one request at a time. */
async function refreshAuthors() {
  const now = Date.now();
  let changed = false;
  const next: AuthorMods = { ...authorMods };
  for (const a of hidden.authors) {
    if (!isStale(next[a.hash]?.at, now)) continue;
    try {
      const res = await fetch(`${location.origin}/list/mod?a=${encodeURIComponent(a.hash)}`, { credentials: 'omit' });
      if (!res.ok) continue;
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      const mods = [...doc.querySelectorAll('.mods .mod')].map(cardOf).filter((c): c is Card => !!c);
      next[a.hash] = { mods, at: now };
      changed = true;
    } catch {
      /* offline: keep the old list */
    }
  }
  // Forget lists of authors that are no longer hidden.
  for (const hash of Object.keys(next)) {
    if (!hidden.authors.some((a) => a.hash === hash)) { delete next[hash]; changed = true; }
  }
  if (changed) {
    authorMods = next;
    await authorModsItem.setValue(next);
  }
}

function cardOf(card: Element): Card | null {
  const a = card.querySelector<HTMLAnchorElement>(':scope > a[href]');
  if (!a) return null;
  const url = new URL(a.getAttribute('href')!, location.origin).pathname;
  const name = card.querySelector('.moddesc h4, .moddesc strong')?.textContent?.trim() ?? '';
  return { url, name };
}

/* ---------- Lists ---------- */

/** /list/mod (not an author's own list, the user opened that on purpose). */
function filterList() {
  if (location.pathname !== '/list/mod' || new URLSearchParams(location.search).has('a')) return;
  const container = document.querySelector<HTMLElement>('main .mods');
  if (!container) return;
  const cards = () => [...container.querySelectorAll<HTMLElement>(':scope > .mod')];
  const bar = chip();
  container.before(bar.el);
  setup(cards, bar);
  // The list appends cards on scroll.
  new MutationObserver(() => apply(cards, bar)).observe(container, { childList: true });
}

function filterHomeLatest() {
  const heading = [...document.querySelectorAll<HTMLElement>('main .mods > h3')]
    .find((h) => /^\s*latest \d+ mods/i.test(h.textContent ?? ''));
  if (!heading) return;
  const cards = () => {
    const out: HTMLElement[] = [];
    for (let el = heading.nextElementSibling; el?.classList.contains('mod'); el = el.nextElementSibling) out.push(el as HTMLElement);
    return out;
  };
  const bar = chip();
  heading.classList.add('vse-ml-heading');
  heading.append(bar.el);
  setup(cards, bar);
}

type Chip = { el: HTMLElement; set: (n: number) => void };

function chip(): Chip {
  const el = document.createElement('div');
  el.className = 'vse-hidden-bar';
  el.dataset.vseInjected = '';
  el.hidden = true;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vse-hidden-chip';
  el.append(btn);
  let count = 0;
  const render = () => {
    btn.replaceChildren(icon(shown ? 'eye-slash' : 'eye', 13),
      document.createTextNode(i18n.t(shown ? 'mods.hideHideAgain' : 'mods.hideShow', [String(count)])));
    btn.setAttribute('aria-pressed', String(shown));
  };
  btn.addEventListener('click', () => {
    shown = !shown;
    track('hidden_shown_toggled', { shown });
    rerender();
  });
  return {
    el,
    set(n) { count = n; el.hidden = n === 0; render(); },
  };
}

function setup(cards: () => HTMLElement[], bar: Chip) {
  renders.add(() => apply(cards, bar));
  apply(cards, bar);
}

function apply(cards: () => HTMLElement[], bar: Chip) {
  let n = 0;
  for (const card of cards()) {
    const c = cardOf(card);
    if (!c) continue;
    addCardButton(card, c);
    const reason = hiddenReason(c, hidden, authorMods);
    card.classList.toggle('vse-hidden-card', !!reason);
    card.classList.toggle('vse-hidden-shown', !!reason && shown);
    const btn = card.querySelector<HTMLButtonElement>('.vse-hide-card');
    if (btn) renderCardButton(btn, reason);
    if (reason) n++;
  }
  bar.set(n);
}

function addCardButton(card: HTMLElement, c: Card) {
  const stats = card.querySelector('.moddesc p.stats');
  if (!stats || stats.querySelector('.vse-hide-card')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vse-hide-card';
  btn.dataset.vseInjected = '';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const reason = hiddenReason(c, hidden, authorMods);
    if (reason === 'author') {
      // Hidden through its author: unhide the author (named in the tooltip).
      const a = hidden.authors.find((x) => hiddenReason(c, { mods: [], authors: [x] }, authorMods));
      if (a) {
        track('mod_hidden', { kind: 'author', action: 'unhide' });
        void saveHidden(toggleAuthor(hidden, a));
      }
      return;
    }
    const mod: HiddenMod = reason === 'mod'
      ? hidden.mods.find((m) => m.url === c.url || (assetIdOf(c.url) ?? '') === m.assetid) ?? { url: c.url, name: c.name }
      : { url: c.url, assetid: assetIdOf(c.url), name: c.name };
    track('mod_hidden', { kind: 'mod', action: reason ? 'unhide' : 'hide' });
    void saveHidden(toggleMod(hidden, mod));
    if (!reason && !mod.assetid) void learnAssetId(mod);
  });
  const pack = stats.querySelector('.vse-pack-add'); // modlists.ts: + comes first
  if (pack) pack.after(btn); else stats.append(btn);
}

function renderCardButton(btn: HTMLButtonElement, reason: 'mod' | 'author' | null) {
  const label = i18n.t(reason === 'author' ? 'mods.hideUnhideAuthor' : reason ? 'mods.hideUnhide' : 'mods.hideMod');
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.setAttribute('aria-pressed', String(!!reason));
  btn.replaceChildren(icon(reason ? 'eye' : 'eye-slash', 13));
}

/** Cards on lists link by alias; the home page links by asset id. Read it once from the mod page. */
async function learnAssetId(mod: HiddenMod) {
  try {
    const res = await fetch(`${location.origin}${mod.url}`, { credentials: 'same-origin' });
    if (!res.ok) return;
    const { assetid } = readModDoc(new DOMParser().parseFromString(await res.text(), 'text/html'));
    if (!assetid) return;
    const cur = await hiddenItem.getValue();
    await hiddenItem.setValue({ ...cur, mods: cur.mods.map((m) => (m.url === mod.url ? { ...m, assetid } : m)) });
  } catch {
    /* matched by url only */
  }
}

/* ---------- Mod page ---------- */

function addPageControls() {
  const dl = document.querySelector('main .edit-asset dl.infobox');
  if (!dl || !document.querySelector('main .edit-asset ul.tabs') || dl.querySelector('.vse-hide-page')) return;
  const { name, assetid } = readModDoc(document);
  const url = location.pathname;
  const mod: HiddenMod = { url, assetid: assetid ?? undefined, name };

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vse-hide-page';
  btn.dataset.vseInjected = '';
  const isOn = () => hidden.mods.some((m) => m.url === url || (!!assetid && m.assetid === assetid));
  const render = () => {
    const on = isOn();
    btn.setAttribute('aria-pressed', String(on));
    btn.replaceChildren(icon(on ? 'eye' : 'eye-slash', 13), document.createTextNode(i18n.t(on ? 'mods.hideUnhide' : 'mods.hideMod')));
  };
  btn.addEventListener('click', () => {
    const on = isOn();
    track('mod_hidden', { kind: 'mod', action: on ? 'unhide' : 'hide' });
    void saveHidden(toggleMod(hidden, mod));
  });
  renders.add(render);
  render();
  const follow = dl.querySelector('a[href="#follow"]')?.closest('dd') ?? dl.querySelector('.vse-pack-page')?.closest('dd');
  if (follow) follow.append(btn);
  else {
    const dd = document.createElement('dd');
    dd.className = 'full-width';
    dd.dataset.vseInjected = '';
    dd.append(btn);
    const download = [...dl.querySelectorAll('dd.full-width')].find((d) => d.querySelector('a.mod-dl'));
    if (download) download.before(dd); else dl.append(dd);
  }
  // A mod hidden from a list (alias only) learns its asset id here.
  const known = hidden.mods.find((m) => m.url === url);
  if (known && assetid && !known.assetid) void saveHidden({ ...hidden, mods: hidden.mods.map((m) => (m === known ? { ...m, assetid } : m)) });

  // First author: "hide all their mods".
  const author = dl.querySelector<HTMLAnchorElement>('a.username[href^="/show/user/"]');
  const hash = author?.getAttribute('href')?.split('/').pop();
  if (!author || !hash) return;
  const who = { hash, name: author.textContent?.trim() ?? hash };
  const ab = document.createElement('button');
  ab.type = 'button';
  ab.className = 'vse-hide-author';
  ab.dataset.vseInjected = '';
  const renderAuthor = () => {
    const on = hidden.authors.some((a) => a.hash === hash);
    const label = i18n.t(on ? 'mods.hideAuthorUndo' : 'mods.hideAuthor', [who.name]);
    ab.title = label;
    ab.setAttribute('aria-label', label);
    ab.setAttribute('aria-pressed', String(on));
    ab.replaceChildren(icon(on ? 'eye' : 'eye-slash', 12));
  };
  ab.addEventListener('click', () => {
    const on = hidden.authors.some((a) => a.hash === hash);
    track('mod_hidden', { kind: 'author', action: on ? 'unhide' : 'hide' });
    void saveHidden(toggleAuthor(hidden, who));
  });
  renders.add(renderAuthor);
  renderAuthor();
  author.after(ab);
}
