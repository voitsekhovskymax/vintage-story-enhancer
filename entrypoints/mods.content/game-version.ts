import { i18n } from '#i18n';
import { track } from '../../shared/analytics';
import { branchOf, parseTag, releaseFit, toggleUrl, type Fit } from '../../shared/gameversion';
import { icon, type FaName } from '../../shared/icons';
import { getLatestStable } from './latest-stable';

const FIT_ICON: Record<Fit, FaName> = { match: 'check', branch: 'exclamation-triangle', other: 'times' };

/** Full label: "For 1.22.7" / "For 1.22.x, not marked for 1.22.7" / "Not for 1.22.x". */
function fitLabel(fit: Fit, latest: string): string {
  const branch = `${branchOf(latest)}.x`;
  if (fit === 'match') return i18n.t('mods.gvMatch', [latest]);
  if (fit === 'branch') return i18n.t('mods.gvBranch', [branch, latest]);
  return i18n.t('mods.gvOther', [branch]);
}

/** Short label for table cells, where the full sentence does not fit. */
function fitShort(fit: Fit, latest: string): string {
  if (fit === 'match') return latest;
  if (fit === 'branch') return `${branchOf(latest)}.x`;
  return i18n.t('mods.gvOtherShort', [`${branchOf(latest)}.x`]);
}

export function fitPill(fit: Fit, latest: string, short = false): HTMLSpanElement {
  const pill = document.createElement('span');
  pill.className = `vse-gv vse-gv--${fit}`;
  pill.dataset.vseInjected = '';
  const full = fitLabel(fit, latest);
  pill.title = fit === 'branch' ? `${full}. ${i18n.t('mods.gvBranchTitle')}` : full;
  pill.append(icon(FIT_ICON[fit], 12), document.createTextNode(short ? fitShort(fit, latest) : full));
  return pill;
}

export async function decorateGameVersions(): Promise<void> {
  const table = document.querySelector<HTMLTableElement>('main table.release-table');
  const listForm = location.pathname === '/list/mod'
    ? document.querySelector<HTMLFormElement>('main form.flex-list[method="get" i]')
    : null;
  if (!table && !listForm) return;
  const latest = await getLatestStable();
  if (!latest) return;
  if (table) {
    decorateReleases(table, latest);
    decorateRecommended(table, latest);
  }
  if (listForm) addListToggle(listForm, latest);
}

/** Files tab: a pill in the "For Game version" cell of every release row. */
function decorateReleases(table: HTMLTableElement, latest: string) {
  const headers = [...table.querySelectorAll('thead th')];
  const col = headers.findIndex((th) => th.classList.contains('gameversion'));
  if (col < 0) return;
  table.querySelectorAll<HTMLTableRowElement>('tbody tr[data-assetid]:not(.retracted)').forEach((tr) => {
    const cell = tr.cells[col];
    if (!cell || cell.querySelector('.vse-gv')) return;
    const tags = [...cell.querySelectorAll('.tag')].map((t) => t.textContent ?? '');
    const fit = releaseFit(tags, latest);
    tr.dataset.vseGv = fit;
    cell.append(fitPill(fit, latest, true));
  });
}

/**
 * Top "Recommended download (for Vintage Story A - B):" block (or "Latest
 * release (for Vintage Story A - B, outdated):" when none fits): a pill after
 * the heading, and when that release is not made for the latest stable game,
 * a line with the newest release that is (✓ first, else ≈).
 */
function decorateRecommended(table: HTMLTableElement, latest: string) {
  const strong = [...document.querySelectorAll<HTMLElement>('main dl.infobox dd strong')]
    .find((s) => /^\s*(recommended\s+download|latest\s+release)\b.*for vintage story/is.test(s.textContent ?? ''));
  const dd = strong?.closest('dd');
  if (!strong || !dd || dd.querySelector('.vse-gv')) return;
  const range = /for Vintage Story\s+(.+?)\s*[,)]/i.exec(strong.textContent ?? '')?.[1] ?? '';
  const fit = parseTag(range) ? releaseFit([range], latest) : 'other';
  strong.after(fitPill(fit, latest));
  if (fit === 'match') return;

  const rows = [...table.querySelectorAll<HTMLTableRowElement>('tbody tr[data-assetid]:not(.retracted)')];
  const best = rows.find((r) => r.dataset.vseGv === 'match') ?? rows.find((r) => r.dataset.vseGv === 'branch');
  const source = best?.querySelector<HTMLAnchorElement>('a.mod-dl');
  const recommended = dd.querySelector<HTMLAnchorElement>('a.mod-dl');
  if (!best || !source || source.href === recommended?.href) return;

  const line = document.createElement('div');
  line.className = 'vse-gv-latest';
  line.dataset.vseInjected = '';
  const label = document.createElement('span');
  const target = best.dataset.vseGv === 'match' ? latest : `${branchOf(latest)}.x`;
  const version = document.createElement('strong');
  version.textContent = best.cells[0]?.textContent?.trim() ?? '';
  label.append(document.createTextNode(`${i18n.t('mods.gvLatestFor', [target])} `), version);

  // The site binds its download-consent prompt to the original a.mod-dl
  // elements on load, so the copy forwards its click to the original.
  const dl = source.cloneNode(true) as HTMLAnchorElement;
  dl.removeAttribute('id');
  dl.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    track('gv_latest_download_clicked');
    source.click();
  }, { capture: true });
  line.append(label, dl);
  dd.append(line);
}

/** /list/mod: chip that adds or removes mv=<branch> ("Only for 1.22.x"). */
function addListToggle(form: HTMLFormElement, latest: string) {
  if (form.parentElement?.querySelector('.vse-gv-only')) return;
  const branch = branchOf(latest);
  const active = new URL(location.href).searchParams.get('mv') === branch;
  const chip = document.createElement('a');
  chip.className = 'vse-gv-only';
  chip.dataset.vseInjected = '';
  chip.href = toggleUrl(location.href, branch);
  chip.title = i18n.t('mods.gvOnlyTitle', [latest]);
  chip.setAttribute('aria-pressed', String(active));
  chip.setAttribute('role', 'button');
  chip.append(icon(active ? 'check-square' : 'square-o', 14), document.createTextNode(i18n.t('mods.gvOnly', [`${branch}.x`])));
  chip.addEventListener('click', () => track('gv_filter_toggled', { on: !active }));
  form.before(chip);
}
