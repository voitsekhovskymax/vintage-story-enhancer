import { browser } from 'wxt/browser';
import type { EventName } from './analytics-events';

/**
 * Sends an analytics event through the background script, which strips page
 * data (see entrypoints/background.ts) and drops it unless the user opted in.
 * Never pass URLs, titles, names or ids in `props`.
 */
export type TrackMessage = { type: 'vse:track'; name: EventName; props?: Record<string, string | number | boolean>; site?: string };

const sentOnce = new Set<string>();

export function track(name: EventName, props?: TrackMessage['props'], opts: { once?: boolean } = {}) {
  if (opts.once) {
    if (sentOnce.has(name)) return;
    sentOnce.add(name);
  }
  const site = document.documentElement.getAttribute('data-vse-site') ?? undefined;
  const msg: TrackMessage = { type: 'vse:track', name, props, site };
  try {
    void browser.runtime.sendMessage(msg).catch(() => {});
  } catch {
    /* extension reloaded: the old content script has no runtime */
  }
}

/** At most once per day per key (e.g. site_active per site), tracked in page localStorage. */
export function trackDaily(name: EventName, props: TrackMessage['props'], key: string) {
  const day = new Date().toISOString().slice(0, 10);
  const storageKey = `vse:daily:${key}`;
  try {
    if (localStorage.getItem(storageKey) === day) return;
    localStorage.setItem(storageKey, day);
  } catch {
    return;
  }
  track(name, props);
}
