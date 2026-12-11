import { analytics } from '#analytics';
import { browser } from 'wxt/browser';
import type { TrackMessage } from '../shared/analytics';
import { compareVersions, pickLatestStable } from '../shared/gameversion';
import {
  analyticsEnabledItem, gameUpdateItem, getSettings, latestStableItem, notifyCountsItem, watchSettings, type NotifyCounts,
} from '../shared/settings';

/**
 * Background:
 *  - forwards analytics events with page data stripped (opt-in, see app.config.ts);
 *  - checks the latest stable game version every 6 h (mods /api/gameversions);
 *  - keeps the toolbar badge: unread notifications first, else "NEW" for a game update;
 *  - fetches wiki / mod DB search results for quick search (no CORS on the mod DB).
 */

export type BgMessage =
  | TrackMessage
  | { type: 'vse:counts'; counts: NotifyCounts }
  | { type: 'vse:qs'; source: 'wiki' | 'mods'; q: string };

const GAME_ALARM = 'vse-game-version';

// The background client accepts event metadata as a 3rd argument (not in the public type);
// we pass our own so no page URL or title ever leaves the browser.
type Props = Record<string, string | number | boolean | undefined>;
const send = (name: string, props: Props | undefined, m: ReturnType<typeof meta>) =>
  (analytics.track as unknown as (n: string, p: Props | undefined, m: object) => Promise<void>)(name, props, m);
const SITES = new Set(['www', 'mods', 'wiki', 'account']);

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
    if (reason === 'install') void browser.tabs.create({ url: browser.runtime.getURL('/privacy.html') + '?welcome=1' });
    if (reason === 'update') void send('extension_updated', { previous: previousVersion ?? '' }, meta());
    void scheduleGameCheck();
  });
  browser.runtime.onStartup?.addListener(() => void scheduleGameCheck());

  browser.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
    const msg = raw as BgMessage;
    if (msg?.type === 'vse:track') {
      void send(msg.name, msg.props, meta(msg.site));
      return;
    }
    if (msg?.type === 'vse:counts') {
      void notifyCountsItem.getValue().then((c) => notifyCountsItem.setValue({ ...c, ...msg.counts }));
      return;
    }
    if (msg?.type === 'vse:qs') {
      // Content scripts on other subdomains would hit CORS (mods) or page CSP; the
      // background has host permissions. The mods page is parsed in the content script.
      const q = msg.q.slice(0, 100);
      const url = msg.source === 'wiki'
        ? `https://wiki.vintagestory.at/api.php?${new URLSearchParams({ action: 'opensearch', format: 'json', limit: '20', namespace: '0', search: q })}`
        : `https://mods.vintagestory.at/list/mod?${new URLSearchParams({ text: q, sortby: 'downloads', sortdir: 'd' })}`;
      fetch(url, { credentials: 'omit' })
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => '')
        .then((body) => sendResponse({ body }));
      return true; // async response
    }
  });

  // Firefox: statistics stop when the user revokes the data collection permission in about:addons.
  browser.permissions?.onRemoved?.addListener((p) => {
    if ((p as { data_collection?: string[] }).data_collection?.includes('technicalAndInteraction')) void analyticsEnabledItem.setValue(false);
  });

  browser.alarms.onAlarm.addListener((a) => { if (a.name === GAME_ALARM) void checkGameVersion(); });
  void scheduleGameCheck();

  // Badge follows storage, so content scripts and the popup only write data.
  notifyCountsItem.watch(() => void updateBadge());
  gameUpdateItem.watch(() => void updateBadge());
  watchSettings(() => void updateBadge());
  void updateBadge();
});

/** Event metadata without page data: only which site (or the extension itself). */
function meta(site?: string) {
  return {
    timestamp: Date.now(),
    sessionId: undefined,
    language: navigator.language,
    referrer: undefined,
    screen: undefined,
    url: `/${site && SITES.has(site) ? site : 'extension'}`,
    title: undefined,
  };
}

async function scheduleGameCheck() {
  const existing = await browser.alarms.get(GAME_ALARM);
  if (!existing) await browser.alarms.create(GAME_ALARM, { periodInMinutes: 360, delayInMinutes: 1 });
}

async function checkGameVersion() {
  if (!(await getSettings()).features.gameUpdates) return;
  try {
    const res = await fetch('https://mods.vintagestory.at/api/gameversions', { credentials: 'omit' });
    const json = (await res.json()) as { gameversions?: { name?: unknown }[] };
    const latest = pickLatestStable((json.gameversions ?? []).map((g) => String(g.name ?? '')));
    if (!latest) return;
    await latestStableItem.setValue({ version: latest, fetchedAt: Date.now() });
    const prev = await gameUpdateItem.getValue();
    // First check: remember the current version silently.
    const seen = prev?.seen ?? latest;
    await gameUpdateItem.setValue({ latest, seen, checkedAt: Date.now() });
    if (prev && compareVersions(latest, prev.latest) > 0) {
      void send('game_update_detected', { version: latest }, meta());
    }
  } catch (e) {
    console.warn('[VSE] game version check failed', e);
  }
}

async function updateBadge() {
  const { features } = await getSettings();
  const counts = await notifyCountsItem.getValue();
  const unread = features.notifyBadge
    ? (counts.mods?.notify ?? 0) + (counts.www?.notify ?? 0) + (counts.www?.inbox ?? 0)
    : 0;
  const game = await gameUpdateItem.getValue();
  const gameNew = features.gameUpdates && !!game && compareVersions(game.latest, game.seen) > 0;
  const action = browser.action ?? (browser as unknown as { browserAction: typeof browser.action }).browserAction;
  if (unread > 0) {
    await action.setBadgeText({ text: unread > 99 ? '99+' : String(unread) });
    await action.setBadgeBackgroundColor({ color: '#c2410c' });
  } else if (gameNew) {
    await action.setBadgeText({ text: 'NEW' });
    await action.setBadgeBackgroundColor({ color: '#b5832a' });
  } else {
    await action.setBadgeText({ text: '' });
  }
}
