import '../../shared/tokens.css';
import '../../shared/ui.css';
import './style.css';

import { i18n } from '#i18n';
import { bootstrap } from '../../shared/core';
import { addBackToTop, addSearchShortcut } from '../../shared/features';
import { styleEditorFrames, tinymceContentCss } from '../../shared/frames';
import { icon, prependIcon, type FaName } from '../../shared/icons';
import { modsFiltersCollapsed, type Settings } from '../../shared/settings';
import { createThemeToggle } from '../../shared/theme';
import { reportModsCounts } from '../../shared/notify';
import { trackFollowedUpdates } from './followed';
import { decorateGameVersions } from './game-version';
import { addHiding } from './hide';
import { addModLists } from './modlists';

export default defineContentScript({
  matches: ['https://mods.vintagestory.at/*'],
  runAt: 'document_start',
  main() {
    void bootstrap('mods', setup);
  },
});

function setup(settings: Settings) {
  addThemeToggle();
  enhanceModPage(settings.features.navIcons);
  enhanceCommentToggles();
  enhanceSort();
  void enhanceFilters();
  markEmptyAndStatusPages();
  groupLatestVersion();
  if (settings.features.gameVersion) void decorateGameVersions();
  if (settings.features.followedUpdates) void trackFollowedUpdates();
  if (settings.features.modLists) void addModLists();
  if (settings.features.hideMods) void addHiding();
  if (settings.features.notifyBadge) reportModsCounts();
  // TinyMCE (comments, mod/release editing): its editing area is an iframe.
  styleEditorFrames('iframe.tox-edit-area__iframe', (d) => !!d.body?.classList.contains('mce-content-body'), tinymceContentCss);
  if (settings.features.navIcons) addNavIcons();
  const search = document.querySelector<HTMLInputElement>('main form.flex-list[method="get" i] input[name="text"]');
  if (search && !search.placeholder) search.placeholder = i18n.t('mods.searchPlaceholder');
  if (settings.features.shortcuts) addSearchShortcut(search);
  if (settings.features.backToTop) addBackToTop();
}

/**
 * Elements created only to group or label existing site nodes are NOT marked
 * data-vse-injected: core.deactivate() removes injected nodes, and these hold
 * the site's own links. Without the site attribute they are unstyled spans.
 */
function wrapperSpan(className: string) {
  const span = document.createElement('span');
  span.className = className;
  return span;
}

/* ---------- Followed-mod cards: group the loose "Latest version: <a>" text ---------- */
function groupLatestVersion() {
  document.querySelectorAll('main .mods .mod .moddesc').forEach((desc) => {
    if (desc.querySelector(':scope > .vse-latest')) return;
    const text = [...desc.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && /\S/.test(n.nodeValue ?? ''));
    if (!text) return;
    const wrap = wrapperSpan('vse-latest');
    desc.insertBefore(wrap, text);
    for (let n: ChildNode | null = text; n; ) {
      const next: ChildNode | null = n.nextSibling;
      wrap.append(n);
      n = next;
    }
  });
}

/* ---------- Theme toggle in the main navigation ---------- */
function addThemeToggle() {
  const nav = document.getElementById('main-nav');
  if (!nav || nav.querySelector('.vse-theme-toggle')) return;
  const anchor = nav.querySelector('.notifications') ?? nav.querySelector('#account-menu') ??
    nav.querySelector('a[href="/login"]');
  nav.insertBefore(createThemeToggle(), anchor);
}

/* ---------- Icons on navigation links (matched by href) ---------- */
function addNavIcons() {
  const nav = document.getElementById('main-nav');
  if (!nav) return;
  const map: [string, FaName][] = [
    ['a[href="/home"]', 'home'],
    ['a[href="/list/mod"]', 'cubes'],
    ['a[href="/list/mod?c=s"]', 'server'],
  ];
  for (const [sel, name] of map) prependIcon(nav.querySelector(`:scope > ${sel}`), name, 16);
  // The login link has a white PNG icon; swap it for a Font Awesome glyph.
  const login = nav.querySelector<HTMLAnchorElement>(':scope > a[href="/login"]');
  if (login) {
    login.querySelector('img')?.remove();
    prependIcon(login, 'sign-in', 16);
  }
  // External links: FA icon after the text; CSS hides the site's ::before image for .vse-external.
  nav.querySelectorAll(':scope > a.external').forEach((a) => {
    if (a.querySelector('.vse-icon')) return;
    a.classList.add('vse-external');
    a.append(icon('external-link', 12));
    a.setAttribute('data-vse-has-icon', '');
  });
}

/* ---------- Sort bar: segmented control with the active option ---------- */
function enhanceSort() {
  const small = document.querySelector<HTMLElement>('div.sort small');
  if (!small) return;
  if (!small.querySelector('.vse-seg')) {
    const items = [...small.querySelectorAll<HTMLElement>(':scope > span')];
    if (items.length) {
      const seg = wrapperSpan('vse-seg');
      items[0]!.before(seg);
      seg.append(...items);
    }
  }

  const by = document.querySelector<HTMLInputElement>('main input[name="sortby"]')?.value;
  const dir = document.querySelector<HTMLInputElement>('main input[name="sortdir"]')?.value;
  if (!by) return;
  small.querySelectorAll<HTMLAnchorElement>('a').forEach((a) => {
    let u: URL;
    try { u = new URL(a.href, location.href); } catch { return; }
    if (u.searchParams.get('sortby') !== by || a.classList.contains('vse-active')) return;
    a.classList.add('vse-active');
    // The link points to the opposite direction, so show the current one.
    a.prepend(icon(dir === 'a' ? 'arrow-up' : 'arrow-down', 14));
    a.title = i18n.t('mods.sortToggle');
  });
}

/* ---------- Comment order / structure toggles ---------- */
/**
 * Site markup: <span>(<a#cmt-ord-asc> | <a#cmt-ord-desc>) (<a#cmt-threaded> | <a#cmt-flat>)</span>.
 * Links move into two segmented groups (their listeners move with them); the
 * "( | )" text is wrapped in .vse-sep so CSS can hide it. State mirrors the
 * cookies the site reads: commentsort (default newest first), commentstructure (default threaded).
 */
function enhanceCommentToggles() {
  const asc = document.getElementById('cmt-ord-asc');
  const span = asc?.parentElement;
  if (!asc || !span || span.querySelector('.vse-seg')) return;
  const ids = [['cmt-ord-asc', 'cmt-ord-desc'], ['cmt-threaded', 'cmt-flat']] as const;
  const links = ids.map((pair) => pair.map((id) => document.getElementById(id)));
  if (links.flat().some((el) => !el || el.parentElement !== span)) return;

  [...span.childNodes].forEach((n) => {
    if (n.nodeType !== Node.TEXT_NODE || !n.textContent?.trim()) return;
    const sep = wrapperSpan('vse-sep');
    n.replaceWith(sep);
    sep.append(n);
  });
  for (const pair of links) {
    const seg = wrapperSpan('vse-seg');
    pair[0]!.before(seg);
    seg.append(...(pair as HTMLElement[]));
  }

  const cookie = (name: string) =>
    document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const setActive = (id: string) => {
    const pair = ids.find((p) => (p as readonly string[]).includes(id));
    pair?.forEach((other) => document.getElementById(other)?.classList.toggle('vse-active', other === id));
  };
  setActive(cookie('commentsort') === 'oldestfirst' ? 'cmt-ord-asc' : 'cmt-ord-desc');
  setActive(cookie('commentstructure') === 'flat' ? 'cmt-flat' : 'cmt-threaded');
  links.flat().forEach((a) => a!.addEventListener('click', () => setActive(a!.id)));
}

/* ---------- Filters: active count, reset, collapse ---------- */
async function enhanceFilters() {
  const form = document.querySelector<HTMLFormElement>('main form.flex-list[method="get" i]');
  if (!form || form.querySelector('.vse-btn-ghost')) return;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const submitSpan = submit?.closest('span');
  if (!submit || !submitSpan) return;
  submitSpan.classList.add('vse-actions');
  prependIcon(submit, 'search', 14);

  const count = countActive(form);

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'vse-btn-ghost';
  reset.dataset.vseInjected = '';
  reset.title = i18n.t('mods.resetTitle');
  reset.append(icon('undo', 14), document.createTextNode(i18n.t('mods.reset')));
  reset.addEventListener('click', () => { location.href = location.pathname; });

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'vse-btn-text';
  toggle.dataset.vseInjected = '';
  const render = () => {
    const collapsed = form.classList.contains('vse-collapsed');
    toggle.replaceChildren(
      icon(collapsed ? 'filter' : 'chevron-up', 14),
      document.createTextNode(i18n.t(collapsed ? 'mods.filters' : 'mods.collapse')),
    );
    toggle.setAttribute('aria-expanded', String(!collapsed));
    if (count) {
      const badge = document.createElement('span');
      badge.className = 'vse-badge';
      badge.textContent = String(count);
      badge.title = i18n.t('mods.activeFilters');
      toggle.append(badge);
    }
  };
  toggle.addEventListener('click', () => {
    form.classList.toggle('vse-collapsed');
    void modsFiltersCollapsed.setValue(form.classList.contains('vse-collapsed'));
    render();
    // Chosen measures widths on init - refresh after showing the fields again.
    refreshChosen(form);
  });

  if (await modsFiltersCollapsed.getValue()) form.classList.add('vse-collapsed');
  render();
  submitSpan.append(toggle, reset);
}

function countActive(form: HTMLFormElement) {
  let n = 0;
  form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[type="text"][name], select[name]')
    .forEach((el) => {
      if (el.classList.contains('chosen-search-input')) return;
      if (el instanceof HTMLInputElement) { if (el.value.trim()) n++; return; }
      if (el.multiple) { if (el.selectedOptions.length) n++; return; }
      if (el.selectedIndex > 0 && el.value !== '' && el.value !== '0') n++;
    });
  return n;
}

/**
 * Content scripts run in an isolated world and cannot call the page's jQuery.
 * jQuery binds its handlers with addEventListener, so a native event with the
 * same name ("chosen:updated") still reaches Chosen.
 */
function refreshChosen(form: HTMLFormElement) {
  form.querySelectorAll('select').forEach((el) => el.dispatchEvent(new Event('chosen:updated')));
}

/* ---------- Empty search result and 404 / 401 pages ---------- */
function markEmptyAndStatusPages() {
  const main = document.querySelector<HTMLElement>('main.innercontent');
  if (!main) return;

  // "No mods found :(" is a bare text node directly in <main> after div.sort.
  if (main.querySelector(':scope > div.sort') && !main.querySelector(':scope > .mods, :scope > .vse-empty')) {
    const text = [...main.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
    if (text) {
      const box = document.createElement('div');
      box.className = 'vse-empty';
      text.replaceWith(box);
      const label = document.createElement('span');
      label.append(text);
      box.append(icon('search', 40), label);
    }
  }

  // Error pages: <main> holds only "<h2>404 - ...</h2>" and a "Go back" link.
  const h2 = main.querySelector(':scope > h2:first-child');
  if (h2 && /^\s*\d{3}\s*-/.test(h2.textContent ?? '') && main.children.length <= 4 &&
      !main.classList.contains('vse-status-page')) {
    main.classList.add('vse-status-page');
    const code = h2.textContent!.trim().slice(0, 3);
    const glyph = icon(code === '401' || code === '403' ? 'lock' : 'compass', 40);
    glyph.dataset.vseInjected = '';
    main.prepend(glyph);
  }
}

/* =========================================================
   Single mod page
   ========================================================= */
function enhanceModPage(withIcons: boolean) {
  if (!document.querySelector('main .edit-asset ul.tabs')) return;
  enhanceTabs(withIcons);
  enhanceActionBars(withIcons);
  enhanceInfobox();
  enhanceTags();
  enhanceReleases();
}

/** Icons on the Description / Files tabs, plus a release count badge on Files. */
function enhanceTabs(withIcons: boolean) {
  const icons: Record<string, FaName> = { 'tab-description': 'file-text-o', 'tab-files': 'download' };
  for (const [id, name] of Object.entries(icons)) {
    const label = document.querySelector<HTMLLabelElement>(`ul.tabs label[for="${id}"]`);
    if (label && withIcons) prependIcon(label, name, 16);
  }
  const files = document.querySelector<HTMLLabelElement>('ul.tabs label[for="tab-files"]');
  // Release rows carry data-assetid; changelog rows and retracted releases are left out.
  const n = document.querySelectorAll('.tab-content.files table.release-table tbody tr[data-assetid]:not(.retracted)').length;
  if (files && n > 0 && !files.querySelector('.vse-badge')) {
    const badge = document.createElement('span');
    badge.className = 'vse-badge';
    badge.dataset.vseInjected = '';
    badge.textContent = String(n);
    files.append(badge);
  }
}

/**
 * GUESS: the Follow/Unfollow/Report buttons only exist for signed-in users, so
 * the markup was not inspected. We style whatever sits in the floated action
 * container and pick icons by button text.
 */
function enhanceActionBars(withIcons: boolean) {
  document.querySelectorAll<HTMLElement>('main .tab-content > div[style*="float: right"]').forEach((bar) => {
    bar.classList.add('vse-actions-bar');
    bar.querySelectorAll<HTMLElement>('a, button').forEach((el) => {
      const text = `${el.textContent ?? ''} ${el.getAttribute('href') ?? ''} ${el.id} ${el.className}`.toLowerCase();
      let name: FaName | null = null;
      if (/unfollow/.test(text)) name = 'bell-slash';
      else if (/follow/.test(text)) name = 'bell';
      else if (/report/.test(text)) { name = 'flag'; el.classList.add('vse-danger'); }
      else if (/add release|edit\/release\/\?modid/.test(text)) name = 'plus';
      else if (/edit/.test(text)) name = 'pencil';
      if (name && withIcons) prependIcon(el, name, 14);
    });
  });
}

/** The site's <dl> mixes <dt> and <dd> for values, so pair children as label/value. */
function enhanceInfobox() {
  const dl = document.querySelector('main dl.infobox');
  if (!dl) return;
  const kids = [...dl.children].filter((el) => !el.matches('dd.full-width'));
  for (let i = 0; i + 1 < kids.length; i += 2) {
    kids[i]!.classList.add('vse-dl-label');
    kids[i + 1]!.classList.add('vse-dl-value');
  }
}

const TAGS_VISIBLE = 10;

/**
 * "+N more" for long tag lists.
 *  1. Site toggle (#more-tags-trigger + label, .tag.hidden): keep it, CSS turns the label into the dashed pill.
 *  2. Site marks .tag.hidden but has no toggle: our pill reveals them.
 *  3. No site folding (all guest pages seen so far, max 7 tags): fold after TAGS_VISIBLE.
 */
function enhanceTags() {
  const dd = document.querySelector<HTMLElement>('main dd.tags');
  if (!dd || dd.querySelector('.vse-tag-more')) return;
  if (dd.querySelector('#more-tags-trigger')) return;

  let folded = [...dd.querySelectorAll<HTMLElement>(':scope > .tag.hidden')];
  if (!folded.length) {
    folded = [...dd.querySelectorAll<HTMLElement>(':scope > .tag')].slice(TAGS_VISIBLE);
  }
  if (!folded.length) return;
  folded.forEach((t) => t.classList.add('vse-tag-folded'));

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vse-tag-more';
  btn.dataset.vseInjected = '';
  const render = () => {
    const open = dd.classList.contains('vse-tags-open');
    btn.replaceChildren(
      icon(open ? 'chevron-up' : 'chevron-down', 12),
      document.createTextNode(open ? i18n.t('mods.tagsLess') : i18n.t('mods.tagsMore', [String(folded.length)])),
    );
    btn.setAttribute('aria-expanded', String(open));
  };
  btn.addEventListener('click', () => {
    const open = dd.classList.toggle('vse-tags-open');
    // .tag.hidden is hidden by the site; lift it while open.
    folded.forEach((t) => t.classList.toggle('hidden', !open && t.dataset.vseWasHidden === ''));
    render();
  });
  folded.forEach((t) => { if (t.classList.contains('hidden')) t.dataset.vseWasHidden = ''; });
  render();
  dd.append(btn);
}

/** Retracted releases: the site's "Release Retracted" cell becomes a danger badge. */
function enhanceReleases() {
  document.querySelectorAll<HTMLTableCellElement>('main .release-table tr.retracted > td[colspan]').forEach((td) => {
    if (td.querySelector('.vse-status')) return;
    const badge = wrapperSpan('vse-status vse-danger');
    badge.append(...td.childNodes);
    td.append(badge);
  });
}
