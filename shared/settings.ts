import { storage } from '#imports';
import type { AuthorMods, Hidden } from './hidden';
import type { PackItem } from './modlists';

export type Site = 'www' | 'mods' | 'wiki' | 'account';
export type ThemeMode = 'auto' | 'light' | 'dark';

export interface Features {
  shortcuts: boolean;
  backToTop: boolean;
  headingLinks: boolean;
  navIcons: boolean;
  /** mods: mark releases as made for the latest stable game version. */
  gameVersion: boolean;
  /** mods home: mark followed mods that got a release since last seen. */
  followedUpdates: boolean;
  /** wiki: hover previews for article links. */
  wikiPreviews: boolean;
  /** mods: copy followed mods as a list, local test pack. */
  modLists: boolean;
  /** mods: hide mods / authors from lists. */
  hideMods: boolean;
  /** wiki: keep the header row of long tables visible. */
  stickyTables: boolean;
  /** wiki: offer (or open) the translation in the reader's language. */
  wikiLanguage: boolean;
  /** all sites: Ctrl/Cmd+K quick search across wiki, mods and forum. */
  quickSearch: boolean;
  /** badge + popup notice when a new stable game version is out. */
  gameUpdates: boolean;
  /** badge with unread forum / mod DB notifications (read from pages you open). */
  notifyBadge: boolean;
}

export interface Settings {
  theme: ThemeMode;
  sites: Record<Site, boolean>;
  features: Features;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto',
  sites: { www: true, mods: true, wiki: true, account: true },
  features: {
    shortcuts: true, backToTop: true, headingLinks: true, navIcons: true, gameVersion: true, followedUpdates: true, wikiPreviews: true, modLists: true,
    hideMods: true, stickyTables: true, wikiLanguage: true, quickSearch: true, gameUpdates: true, notifyBadge: true,
  },
};

/** Synced across devices/browsers profiles where the browser supports it. */
export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: DEFAULT_SETTINGS,
});

/** Deep-merge with defaults so new keys added in later versions get a value. */
export function normalize(s: Partial<Settings> | null | undefined): Settings {
  return {
    theme: s?.theme ?? DEFAULT_SETTINGS.theme,
    sites: { ...DEFAULT_SETTINGS.sites, ...s?.sites },
    features: { ...DEFAULT_SETTINGS.features, ...s?.features },
  };
}

export async function getSettings(): Promise<Settings> {
  return normalize(await settingsItem.getValue());
}

export async function updateSettings(patch: (s: Settings) => Settings): Promise<Settings> {
  const next = patch(await getSettings());
  await settingsItem.setValue(next);
  return next;
}

export function watchSettings(cb: (s: Settings) => void): () => void {
  return settingsItem.watch((v) => cb(normalize(v)));
}

/** Per-site local UI state (not synced), e.g. collapsed filter panel. */
export const modsFiltersCollapsed = storage.defineItem<boolean>('local:mods.filtersCollapsed', {
  fallback: false,
});

/** Latest stable game version from mods /api/gameversions (see mods.content/latest-stable.ts). */
export const latestStableItem = storage.defineItem<{ version: string; fetchedAt: number } | null>(
  'local:mods.latestStable',
  { fallback: null },
);

/** Followed mods: asset id -> newest version the user has seen (see mods.content/followed.ts). */
export const followedSeenItem = storage.defineItem<Record<string, string>>('local:mods.followedSeen', {
  fallback: {},
});

/** mods test pack (see mods.content/modlists.ts). */
export const testPackItem = storage.defineItem<PackItem[]>('local:mods.testPack', { fallback: [] });

/** Opt-in for anonymous usage statistics (off until the user agrees). Read by app.config.ts. */
export const analyticsEnabledItem = storage.defineItem<boolean>('local:analytics.enabled', { fallback: false });
/** Whether the user has answered the statistics question (welcome page or popup). */
export const analyticsAskedItem = storage.defineItem<boolean>('local:analytics.asked', { fallback: false });

/** Background game-version check: newest stable seen by the check vs. acknowledged by the user. */
export const gameUpdateItem = storage.defineItem<{ latest: string; seen: string; checkedAt: number } | null>(
  'local:gameUpdate',
  { fallback: null },
);

/** Unread counts read from site headers when the user opens a page (never fetched). */
export type NotifyCounts = { mods?: { notify: number; at: number }; www?: { notify: number; inbox: number; at: number } };
export const notifyCountsItem = storage.defineItem<NotifyCounts>('local:notifyCounts', { fallback: {} });

/** Hidden on the mod DB (synced). Mods match by url path or asset id; authors by profile hash (see shared/hidden.ts). */
export const hiddenItem = storage.defineItem<Hidden>('sync:hidden', { fallback: { mods: [], authors: [] } });
/** Cached mod lists of hidden authors (refreshed every few days). */
export const authorModsItem = storage.defineItem<AuthorMods>('local:mods.authorMods', { fallback: {} });

/** wiki: preferred translation language and whether to open it automatically. */
export const wikiLanguageItem = storage.defineItem<{ lang: string | null; auto: boolean; dismissed: string[] }>(
  'local:wiki.language',
  { fallback: { lang: null, auto: false, dismissed: [] } },
);

export const SITE_URLS: Record<Site, string> = {
  www: 'https://www.vintagestory.at/',
  mods: 'https://mods.vintagestory.at/',
  wiki: 'https://wiki.vintagestory.at/',
  account: 'https://account.vintagestory.at/',
};
