import { i18n } from '#i18n';
import { track } from '../../shared/analytics';
import { toast } from '../../shared/features';
import { branchOf } from '../../shared/gameversion';
import { icon } from '../../shared/icons';
import {
  findPackItem, formatCommands, formatReadable, togglePackItem, type PackItem, type Resolved,
} from '../../shared/modlists';
import { testPackItem } from '../../shared/settings';
import { fitPill } from './game-version';
import { getLatestStable } from './latest-stable';
import { readModDoc, resolveAll, resolveMod } from './mod-resolve';

/**
 * Mod lists: "Copy mod list" for the home page's Followed Mods, and a local
 * test pack (+ toggles on cards and mod pages, floating button, side panel).
 * Both copy as `/moddb install` commands or as a readable list.
 */

type Entry = { url: string; name: string };

let pack: PackItem[] = [];
const renders = new Set<() => void>();
const rerender = () => renders.forEach((fn) => fn());

export async function addModLists() {
  pack = await testPackItem.getValue();
  testPackItem.watch((v) => { pack = v ?? []; rerender(); });
  addFollowedCopy();
  addCardToggles();
  addPageToggle();
  addPackButton();
}

async function savePack(next: PackItem[]) {
  pack = next;
  rerender();
  await testPackItem.setValue(next);
}

/* ---------- Copy menu (shared by home and the panel) ---------- */

function copyMenu(entries: () => Entry[], opts: { label: string; up?: boolean }): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = `vse-copy${opts.up ? ' vse-copy--up' : ''}`;
  wrap.dataset.vseInjected = '';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vse-btn-ghost';
  btn.setAttribute('aria-haspopup', 'menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.append(icon('clipboard', 14), document.createTextNode(opts.label), icon('caret-down', 12));
  const menu = document.createElement('div');
  menu.className = 'vse-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  const status = document.createElement('div');
  status.className = 'vse-menu-status';
  const item = (label: string, hint: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    const t = document.createElement('span');
    t.textContent = label;
    const h = document.createElement('small');
    h.textContent = hint;
    b.append(t, h);
    return b;
  };
  const cmds = item(i18n.t('mods.mlCommands'), i18n.t('mods.mlCommandsHint'));
  const readable = item(i18n.t('mods.mlReadable'), i18n.t('mods.mlReadableHint'));
  menu.append(status, cmds, readable);
  wrap.append(btn, menu);

  let result: { latest: string; list: Resolved[] } | null = null;
  let run = 0;
  const close = () => {
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', esc, true);
  };
  const outside = (e: Event) => { if (!wrap.contains(e.target as Node)) close(); };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); btn.focus(); } };

  // Resolve when the menu opens, so the copy itself happens inside the click
  // (the clipboard API needs a fresh user gesture).
  const open = async () => {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc, true);
    const id = ++run;
    result = null;
    cmds.disabled = readable.disabled = true;
    status.hidden = false;
    status.textContent = i18n.t('mods.mlResolving', ['0', String(entries().length)]);
    const latest = await getLatestStable();
    if (!latest) { status.textContent = i18n.t('mods.mlNoVersion'); return; }
    const list = await resolveAll(entries(), latest, (done, total) => {
      if (id === run) status.textContent = i18n.t('mods.mlResolving', [String(done), String(total)]);
    });
    if (id !== run) return;
    result = { latest, list };
    status.hidden = true;
    cmds.disabled = readable.disabled = false;
  };
  btn.addEventListener('click', () => (menu.hidden ? void open() : close()));

  const copy = async (commands: boolean) => {
    if (!result) return;
    const { latest, list } = result;
    const text = commands ? formatCommands(list) : formatReadable(list, latest, location.origin);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast(i18n.t('mods.mlCopyFailed'));
      return;
    }
    track('mod_list_copied', { source: opts.up ? 'pack' : 'followed', format: commands ? 'commands' : 'readable', count: list.length });
    const ok = list.filter((m) => m.release).length;
    toast(commands && ok < list.length
      ? i18n.t('mods.mlCopiedSome', [String(ok), String(list.length), `${branchOf(latest)}.x`])
      : i18n.t('mods.mlCopied', [String(list.length)]));
    close();
  };
  cmds.addEventListener('click', () => void copy(true));
  readable.addEventListener('click', () => void copy(false));
  return wrap;
}

/* ---------- Home: Followed Mods ---------- */

function cardEntry(card: Element): (Entry & { logo?: string }) | null {
  const a = card.querySelector<HTMLAnchorElement>(':scope > a[href]');
  if (!a) return null;
  const url = new URL(a.href).pathname;
  const name = card.querySelector('.moddesc h4, .moddesc strong')?.textContent?.trim() ?? url;
  const logo = card.querySelector<HTMLImageElement>(':scope > a > img')?.src;
  return { url, name, logo };
}

function addFollowedCopy() {
  const heading = [...document.querySelectorAll<HTMLElement>('main .mods > h3')]
    .find((h) => /^\s*followed mods(?![a-z])/i.test(h.textContent ?? ''));
  if (!heading || heading.querySelector('.vse-copy')) return;
  const entries = () => {
    const out: Entry[] = [];
    for (let el = heading.nextElementSibling; el?.classList.contains('mod'); el = el.nextElementSibling) {
      const e = cardEntry(el);
      if (e) out.push(e);
    }
    return out;
  };
  if (!entries().length) return;
  heading.classList.add('vse-ml-heading');
  heading.append(copyMenu(entries, { label: i18n.t('mods.mlCopy') }));
}

/* ---------- + toggles ---------- */

function toggleButton(className: string, getItem: () => PackItem, withText: boolean): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.dataset.vseInjected = '';
  const render = () => {
    const item = getItem();
    const on = !!findPackItem(pack, item);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = i18n.t(on ? 'mods.packRemove' : 'mods.packAdd');
    btn.replaceChildren(icon(on ? 'check' : 'plus', 13));
    if (withText) btn.append(document.createTextNode(i18n.t(on ? 'mods.packIn' : 'mods.packAdd')));
    else btn.setAttribute('aria-label', btn.title);
  };
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const item = getItem();
    track('test_pack_changed', { action: findPackItem(pack, item) ? 'remove' : 'add', from: className === 'vse-pack-add' ? 'card' : 'page' });
    void savePack(togglePackItem(pack, item));
  });
  const update = () => { if (btn.isConnected) render(); else renders.delete(update); };
  renders.add(update);
  render();
  return btn;
}

function addCardToggles() {
  const container = document.querySelector('main .mods');
  if (!container) return;
  const decorate = () => container.querySelectorAll(':scope > .mod').forEach((card) => {
    const stats = card.querySelector('.moddesc p.stats');
    if (!stats || stats.querySelector('.vse-pack-add')) return;
    const entry = cardEntry(card);
    if (!entry) return;
    const assetid = /^\/show\/mod\/(\d+)/.exec(entry.url)?.[1];
    const btn = toggleButton('vse-pack-add', () => ({ ...entry, assetid, addedAt: Date.now() }), false);
    const hide = stats.querySelector('.vse-hide-card'); // hide.ts: keep + before the eye
    if (hide) hide.before(btn); else stats.append(btn);
  });
  decorate();
  // /list/mod appends cards on scroll.
  new MutationObserver(decorate).observe(container, { childList: true });
}

function addPageToggle() {
  const dl = document.querySelector('main .edit-asset dl.infobox');
  if (!dl || !document.querySelector('main table.release-table') || dl.querySelector('.vse-pack-page')) return;
  const { name, assetid } = readModDoc(document);
  const url = location.pathname;
  const getItem = (): PackItem => ({ url, assetid: assetid ?? undefined, name, addedAt: Date.now() });
  const btn = toggleButton('vse-pack-page', getItem, true);
  const follow = dl.querySelector('a[href="#follow"]')?.closest('dd');
  if (follow) {
    follow.append(btn);
  } else {
    const dd = document.createElement('dd');
    dd.className = 'full-width';
    dd.dataset.vseInjected = '';
    dd.append(btn);
    const download = [...dl.querySelectorAll('dd.full-width')].find((d) => d.querySelector('a.mod-dl'));
    if (download) download.before(dd); else dl.append(dd);
  }
  // A mod added by its alias learns its asset id here (cards on home use /show/mod/<id>).
  const known = findPackItem(pack, { url, assetid });
  if (known && assetid && !known.assetid) {
    void savePack(pack.map((p) => (p === known ? { ...p, assetid } : p)));
  }
}

/* ---------- Floating button + panel ---------- */

function addPackButton() {
  if (document.querySelector('.vse-pack-fab')) return;
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'vse-pack-fab';
  fab.dataset.vseInjected = '';
  const count = document.createElement('span');
  count.className = 'vse-badge';
  fab.append(icon('cubes', 16), document.createTextNode(i18n.t('mods.packTitle')), count);
  document.body.append(fab);

  let panel: HTMLElement | null = null;
  const renderFab = () => {
    fab.hidden = pack.length === 0;
    count.textContent = String(pack.length);
    fab.title = i18n.t('mods.packOpen');
  };
  renders.add(renderFab);
  renderFab();
  fab.addEventListener('click', () => { if (!panel) track('test_pack_opened'); if (!panel) panel = openPanel(() => { panel = null; fab.focus(); }); });
}

function openPanel(onClose: () => void): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'vse-pack-backdrop';
  backdrop.dataset.vseInjected = '';
  const panel = document.createElement('aside');
  panel.className = 'vse-pack-panel';
  panel.dataset.vseInjected = '';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', i18n.t('mods.packTitle'));

  // Plain divs: the mod DB styles <header>/<footer> elements site-wide.
  const head = document.createElement('div');
  head.className = 'vse-pack-head';
  const h = document.createElement('h2');
  h.textContent = i18n.t('mods.packTitle');
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'vse-btn-text vse-pack-close';
  closeBtn.title = closeBtn.ariaLabel = i18n.t('mods.packClose');
  closeBtn.append(icon('times', 16));
  head.append(h, closeBtn);

  const list = document.createElement('ul');
  list.className = 'vse-pack-list';
  const empty = document.createElement('p');
  empty.className = 'vse-pack-empty';
  empty.textContent = i18n.t('mods.packEmpty');

  const foot = document.createElement('div');
  foot.className = 'vse-pack-foot';
  const copy = copyMenu(() => pack.map((p) => ({ url: p.url, name: p.name })), { label: i18n.t('mods.mlCopyShort'), up: true });
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'vse-btn-ghost vse-danger';
  const confirm = document.createElement('span');
  confirm.className = 'vse-pack-confirm';
  const renderFoot = (confirming = false) => {
    clear.hidden = confirming;
    confirm.hidden = !confirming;
    clear.replaceChildren(icon('trash-o', 14), document.createTextNode(i18n.t('mods.packClear')));
    if (confirming) {
      const q = document.createElement('span');
      q.textContent = i18n.t('mods.packClearConfirm', [String(pack.length)]);
      const yes = document.createElement('button');
      yes.type = 'button';
      yes.className = 'vse-btn-ghost vse-danger';
      yes.textContent = i18n.t('mods.packClearYes');
      yes.addEventListener('click', () => { track('test_pack_changed', { action: 'clear', from: 'panel' }); void savePack([]); renderFoot(false); });
      const no = document.createElement('button');
      no.type = 'button';
      no.className = 'vse-btn-text';
      no.textContent = i18n.t('mods.packClearNo');
      no.addEventListener('click', () => renderFoot(false));
      confirm.replaceChildren(q, yes, no);
    }
  };
  clear.addEventListener('click', () => renderFoot(true));
  renderFoot(false);
  foot.append(copy, clear, confirm);
  panel.append(head, list, empty, foot);

  let latest: string | null = null;
  const renderList = () => {
    empty.hidden = pack.length > 0;
    foot.hidden = pack.length === 0;
    const rows = new Map([...list.children].map((li) => [(li as HTMLElement).dataset.url!, li as HTMLElement]));
    const keep = new Set<string>();
    for (const item of pack) {
      keep.add(item.url);
      let li = rows.get(item.url);
      if (!li) {
        li = packRow(item);
        list.append(li);
        if (latest) fillRow(li, item, latest);
      }
    }
    rows.forEach((li, url) => { if (!keep.has(url)) li.remove(); });
  };

  const close = () => {
    renders.delete(renderList);
    document.removeEventListener('keydown', esc);
    backdrop.remove();
    panel.remove();
    onClose();
  };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  backdrop.addEventListener('click', close);
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', esc);
  renders.add(renderList);
  renderList();
  document.body.append(backdrop, panel);
  closeBtn.focus();

  void getLatestStable().then((v) => {
    latest = v;
    if (!v) return;
    // Sequentially, like resolveAll: one request at a time.
    void [...list.children].reduce<Promise<void>>(async (prev, li) => {
      await prev;
      const item = pack.find((p) => p.url === (li as HTMLElement).dataset.url);
      if (item && li.isConnected) await fillRow(li as HTMLElement, item, v);
    }, Promise.resolve());
  });
  return panel;
}

function packRow(item: PackItem): HTMLElement {
  const li = document.createElement('li');
  li.dataset.url = item.url;
  const logo = document.createElement('span');
  logo.className = 'vse-pack-logo';
  if (item.logo) {
    const img = document.createElement('img');
    img.src = item.logo;
    img.alt = '';
    logo.append(img);
  } else {
    logo.append(icon('cube', 16));
  }
  const body = document.createElement('span');
  body.className = 'vse-pack-body';
  const a = document.createElement('a');
  a.href = item.url;
  a.textContent = item.name;
  const meta = document.createElement('span');
  meta.className = 'vse-pack-meta';
  meta.textContent = i18n.t('mods.packChecking');
  body.append(a, meta);
  const rm = document.createElement('button');
  rm.type = 'button';
  rm.className = 'vse-btn-text vse-pack-remove';
  rm.title = rm.ariaLabel = i18n.t('mods.packRemove');
  rm.append(icon('times', 14));
  rm.addEventListener('click', () => { track('test_pack_changed', { action: 'remove', from: 'panel' }); void savePack(pack.filter((p) => p.url !== item.url)); });
  li.append(logo, body, rm);
  return li;
}

async function fillRow(li: HTMLElement, item: PackItem, latest: string) {
  const r = await resolveMod(item.url, latest, item.name);
  const meta = li.querySelector('.vse-pack-meta');
  if (!meta) return;
  if (r.error) {
    meta.textContent = i18n.t('mods.packLoadFailed');
  } else if (!r.fit) {
    meta.textContent = i18n.t('mods.packNoReleases');
  } else if (!r.release) {
    meta.replaceChildren(fitPill('other', latest, true));
  } else {
    meta.replaceChildren(document.createTextNode(r.release.version), fitPill(r.fit!, latest, true));
  }
}
