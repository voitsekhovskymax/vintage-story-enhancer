import { browser } from 'wxt/browser';
import type { NotifyCounts } from './settings';

/**
 * Unread counts for the toolbar badge, read from the header of a page the user
 * opened (the sites keep them up to date). Never fetches notification pages:
 * opening those marks everything read.
 */
const num = (el: Element | null | undefined) => {
  if (!el || el.classList.contains('ipsHide')) return 0;
  const n = parseInt(el.textContent?.replace(/\D/g, '') ?? '', 10);
  return Number.isFinite(n) ? n : 0;
};

function send(counts: NotifyCounts) {
  try {
    void browser.runtime.sendMessage({ type: 'vse:counts', counts }).catch(() => {});
  } catch {
    /* extension reloaded */
  }
}

/** mods: <span class="notifications"><a href="/notifications"><span class="notificationcount">N</span>. */
export function reportModsCounts() {
  const read = () => ({ mods: { notify: num(document.querySelector('#main-nav a[href="/notifications"] .notificationcount')), at: Date.now() } });
  send(read());
}

/** www (Invision): two copies of each counter (desktop + mobile); IPS polls and updates them in place. */
export function reportWwwCounts() {
  const first = (t: string) => document.querySelector(`.ipsNotificationCount[data-notificationtype="${t}"]`);
  let last = '';
  const read = () => {
    const c = { notify: num(first('notify')), inbox: num(first('inbox')) };
    const key = `${c.notify}/${c.inbox}`;
    if (key === last) return;
    last = key;
    send({ www: { ...c, at: Date.now() } });
  };
  read();
  for (const t of ['notify', 'inbox']) {
    const el = first(t);
    if (el) new MutationObserver(read).observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
  }
}
