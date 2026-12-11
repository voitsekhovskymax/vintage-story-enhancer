import { i18n } from '#i18n';
import { track } from '../../shared/analytics';
import { changelogsToOpen, diffFollowed, parseLatestVersion } from '../../shared/followed';
import { icon } from '../../shared/icons';
import { followedSeenItem } from '../../shared/settings';

const CHANGELOG_HASH = '#vse-changelog';

/**
 * Home: marks "Followed Mods" cards whose newest version differs from the one
 * stored when the user last saw it. Mod page: stores the newest version as seen,
 * and on #vse-changelog opens the Files tab with the new changelogs expanded.
 * Everything stays in local extension storage.
 */
export async function trackFollowedUpdates(): Promise<void> {
  const cards = followedCards();
  if (cards.length) await markHome(cards);
  else if (document.querySelector('main table.release-table')) await markModPageSeen();
}

type Card = { el: HTMLElement; id: string; version: string };

function followedCards(): Card[] {
  const heading = followedHeading();
  const cards: Card[] = [];
  for (let el = heading?.nextElementSibling; el?.classList.contains('mod'); el = el.nextElementSibling) {
    const id = /\/show\/mod\/(\d+)/.exec(el.querySelector('a[href*="/show/mod/"]')?.getAttribute('href') ?? '')?.[1];
    const version = parseLatestVersion(el.querySelector('.moddesc')?.textContent ?? '');
    if (id && version) cards.push({ el: el as HTMLElement, id, version });
  }
  return cards;
}

async function markHome(cards: Card[]) {
  const seen = await followedSeenItem.getValue();
  const current = Object.fromEntries(cards.map((c) => [c.id, c.version]));
  const { updated, baseline } = diffFollowed(current, seen);
  if (Object.keys(baseline).length) await followedSeenItem.setValue({ ...seen, ...baseline });

  const marked = cards.filter((c) => c.id in updated);
  if (!marked.length) return;

  const markSeen = async (list: Card[]) => {
    const now = await followedSeenItem.getValue();
    await followedSeenItem.setValue({ ...now, ...Object.fromEntries(list.map((c) => [c.id, c.version])) });
    list.forEach(unmark);
    if (!document.querySelector('[data-vse-updated]')) followedHeading()?.querySelector('.vse-fu-head')?.remove();
  };

  for (const card of marked) {
    card.el.dataset.vseUpdated = '';
    const badge = document.createElement('span');
    badge.className = 'vse-fu-badge';
    badge.dataset.vseInjected = '';
    badge.title = i18n.t('mods.fuUpdatedTitle');
    badge.append(icon('refresh', 11), document.createTextNode(i18n.t('mods.fuUpdated')));
    card.el.append(badge);

    const line = document.createElement('span');
    line.className = 'vse-fu-line';
    line.dataset.vseInjected = '';
    const link = document.createElement('a');
    // The previous version rides along: the click below marks the mod seen before the page loads.
    link.href = `/show/mod/${card.id}${CHANGELOG_HASH}=${encodeURIComponent(updated[card.id]!)}`;
    link.textContent = i18n.t('mods.fuWhatsNew');
    link.addEventListener('click', () => track('followed_whats_new_clicked'));
    line.append(document.createTextNode(`${i18n.t('mods.fuWas', [updated[card.id]!])} · `), link);
    const desc = card.el.querySelector('.moddesc');
    (desc?.querySelector(':scope > .vse-latest') ?? desc)?.append(line);

    // Opening the mod in any way counts as seen (middle-click included).
    const onOpen = (e: MouseEvent) => {
      if ((e.target as Element).closest('a[href]')) void markSeen([card]);
    };
    card.el.addEventListener('click', onOpen);
    card.el.addEventListener('auxclick', onOpen);
  }

  const head = document.createElement('span');
  head.className = 'vse-fu-head';
  head.dataset.vseInjected = '';
  const count = document.createElement('span');
  count.className = 'vse-badge';
  count.textContent = String(marked.length);
  count.title = i18n.t('mods.fuUpdated');
  const all = document.createElement('button');
  all.type = 'button';
  all.className = 'vse-btn-text';
  all.append(icon('check', 14), document.createTextNode(i18n.t('mods.fuMarkAll')));
  all.addEventListener('click', () => { track('followed_mark_all_seen', { count: marked.length }); void markSeen(marked); });
  head.append(count, all);
  followedHeading()?.append(head);
}

/** The site's English heading; our count/button get appended inside it. */
function followedHeading() {
  return [...document.querySelectorAll<HTMLElement>('main .mods > h3')]
    .find((h) => /^\s*followed mods(?![a-z])/i.test(h.textContent ?? ''));
}

function unmark(card: Card) {
  delete card.el.dataset.vseUpdated;
  card.el.querySelectorAll('.vse-fu-badge, .vse-fu-line').forEach((n) => n.remove());
}

/** The mod's asset id sits in an inline script: `assetid = 1194;`. */
function pageAssetId(): string | null {
  for (const s of document.querySelectorAll('script:not([src])')) {
    const m = /\bassetid\s*=\s*(\d+)\s*;/.exec(s.textContent ?? '');
    if (m) return m[1]!;
  }
  return null;
}

async function markModPageSeen() {
  const id = pageAssetId();
  const rows = [...document.querySelectorAll<HTMLTableRowElement>('main table.release-table tbody tr[data-assetid]:not(.retracted)')];
  const versions = rows.map((r) => r.cells[0]?.textContent?.trim() ?? '');
  if (!id || !versions[0]) return;
  const seen = await followedSeenItem.getValue();
  const was = seen[id];

  if (location.hash === CHANGELOG_HASH || location.hash.startsWith(`${CHANGELOG_HASH}=`)) {
    const from = decodeURIComponent(location.hash.slice(CHANGELOG_HASH.length + 1)) || was;
    history.replaceState(null, '', `${location.pathname}${location.search}#tab-files`);
    document.querySelector<HTMLInputElement>('input#tab-files')?.click();
    const n = changelogsToOpen(versions, from);
    rows.slice(0, n).forEach((row) => {
      const box = document.getElementById(`cl-trigger-${row.dataset.assetid}`) as HTMLInputElement | null;
      if (!box || box.checked) return;
      box.checked = true;
      box.dispatchEvent(new Event('change', { bubbles: true })); // site flips its "Show"/"Hide" label
    });
    rows[0]!.scrollIntoView({ block: 'center' });
  }

  // Only mods that showed up in "Followed Mods" are tracked.
  if (was !== undefined && was !== versions[0]) {
    await followedSeenItem.setValue({ ...seen, [id]: versions[0] });
  }
}
