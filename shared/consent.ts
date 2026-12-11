import { browser } from 'wxt/browser';
import { track } from './analytics';
import { analyticsAskedItem, analyticsEnabledItem } from './settings';

/** Extension pages only (popup, privacy page): turns anonymous statistics on or off. */

export const statsHost = (): string | null => {
  if (!import.meta.env.WXT_UMAMI_WEBSITE_ID) return null;
  const api = (import.meta.env.WXT_UMAMI_API_URL as string | undefined) ?? 'https://cloud.umami.is/api';
  try { return new URL(api).hostname; } catch { return null; }
};

// Firefox 140+: statistics are an optional data collection permission the user grants.
type DataPerms = { data_collection?: string[] };
const FF_PERMS: DataPerms = { data_collection: ['technicalAndInteraction'] };
const firefoxDataPerms = () =>
  import.meta.env.FIREFOX &&
  !!(browser.runtime.getManifest() as { browser_specific_settings?: { gecko?: { data_collection_permissions?: unknown } } })
    .browser_specific_settings?.gecko?.data_collection_permissions;

/** Call straight from a click handler: Firefox asks for the permission there. */
export async function setStatistics(on: boolean, from: 'welcome' | 'popup' | 'privacy'): Promise<boolean> {
  if (on && firefoxDataPerms()) {
    try {
      const granted = await browser.permissions.request(FF_PERMS as Parameters<typeof browser.permissions.request>[0]);
      if (!granted) return false;
    } catch {
      /* older Firefox without data collection permissions */
    }
  }
  if (!on && firefoxDataPerms()) {
    try { await browser.permissions.remove(FF_PERMS as Parameters<typeof browser.permissions.remove>[0]); } catch { /* not granted */ }
  }
  await analyticsAskedItem.setValue(true);
  await analyticsEnabledItem.setValue(on);
  if (on) track('analytics_enabled', { from });
  return on;
}
