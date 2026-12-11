// Every analytics event the extension can send. This list is the single source
// of truth: track() only accepts these names, and the Privacy page renders it.
// Rule: no page URLs, titles, search text, mod/user names or ids, ever.
// No imports, so the privacy page and tests can read it anywhere.

export type EventProp = { name: string; values: string };
export type EventDef = { name: string; area: string; when: string; props?: EventProp[] };

// `values` is language-neutral on purpose (the privacy page shows it in every locale);
// `when` is the English text of the locale key `ev.<name>`.
const SITE: EventProp = { name: 'site', values: 'www | mods | wiki | account' };

export const ANALYTICS_EVENTS = [
  // Extension
  { name: 'analytics_enabled', area: 'Extension', when: 'You turn on anonymous statistics (sent once, right after you agree).', props: [{ name: 'from', values: 'welcome | popup | privacy' }] },
  { name: 'extension_updated', area: 'Extension', when: 'The extension was updated to a new version.', props: [{ name: 'previous', values: '0.2.0' }] },
  { name: 'popup_opened', area: 'Extension', when: 'You open the extension popup.' },
  { name: 'setting_changed', area: 'Extension', when: 'You change a setting in the popup.', props: [{ name: 'setting', values: 'theme | site:wiki | feature:wikiPreviews | statistics ...' }, { name: 'value', values: 'on | off | auto | light | dark' }] },
  { name: 'site_active', area: 'Extension', when: 'You open one of the sites with the extension active (at most once per site per day).', props: [SITE] },
  { name: 'theme_toggled', area: 'Extension', when: 'You use the theme button on a site.', props: [SITE, { name: 'theme', values: 'auto | light | dark' }] },
  { name: 'search_shortcut_used', area: 'Extension', when: 'You press / to jump to a site search box.', props: [SITE] },
  { name: 'back_to_top_clicked', area: 'Extension', when: 'You use the back-to-top button.', props: [SITE] },
  // Quick search
  { name: 'quick_search_opened', area: 'Quick search', when: 'You open quick search (Ctrl/Cmd+K).', props: [SITE] },
  { name: 'quick_search_result_opened', area: 'Quick search', when: 'You open a quick search result.', props: [{ name: 'source', values: 'wiki | mods | forum | link' }] },
  // Notifications and game updates
  { name: 'game_update_detected', area: 'Updates', when: 'A new stable game version was found by the background check.', props: [{ name: 'version', values: '1.22.8' }] },
  { name: 'game_update_opened', area: 'Updates', when: 'You open the game version notice in the popup.' },
  { name: 'notifications_opened', area: 'Updates', when: 'You open notifications or messages from the popup.', props: [{ name: 'target', values: 'forum | messages | mods' }] },
  // Mod DB
  { name: 'gv_filter_toggled', area: 'Mod DB', when: 'You use the "Only for 1.22.x" chip on the mod list.', props: [{ name: 'on', values: 'true | false' }] },
  { name: 'gv_latest_download_clicked', area: 'Mod DB', when: 'You use the "Latest for 1.22.x" download button on a mod page.' },
  { name: 'followed_whats_new_clicked', area: 'Mod DB', when: 'You open "What\'s new" on an updated followed mod.' },
  { name: 'followed_mark_all_seen', area: 'Mod DB', when: 'You press "Mark all as seen" in Followed Mods.', props: [{ name: 'count', values: '0, 1, 2 ...' }] },
  { name: 'mod_list_copied', area: 'Mod DB', when: 'You copy a mod list.', props: [{ name: 'source', values: 'followed | pack' }, { name: 'format', values: 'commands | readable' }, { name: 'count', values: '0, 1, 2 ...' }] },
  { name: 'test_pack_changed', area: 'Mod DB', when: 'You add or remove mods in the test pack.', props: [{ name: 'action', values: 'add | remove | clear' }, { name: 'from', values: 'card | page | panel' }] },
  { name: 'test_pack_opened', area: 'Mod DB', when: 'You open the test pack panel.' },
  { name: 'mod_hidden', area: 'Mod DB', when: 'You hide or unhide a mod or an author.', props: [{ name: 'kind', values: 'mod | author' }, { name: 'action', values: 'hide | unhide' }] },
  { name: 'hidden_shown_toggled', area: 'Mod DB', when: 'You show or hide the hidden mods on a list.', props: [{ name: 'shown', values: 'true | false' }] },
  // Wiki
  { name: 'wiki_preview_shown', area: 'Wiki', when: 'A link preview card was shown (at most once per page).' },
  { name: 'heading_link_copied', area: 'Wiki', when: 'You copy a link to a wiki heading.' },
  { name: 'wiki_translation_prompt', area: 'Wiki', when: 'You answer the "This page is available in your language" bar.', props: [{ name: 'action', values: 'open | always | dismiss' }, { name: 'lang', values: 'uk, de, pt-br ...' }] },
  { name: 'wiki_translation_redirected', area: 'Wiki', when: 'A page opened in your language automatically.', props: [{ name: 'lang', values: 'uk, de, pt-br ...' }] },
] as const satisfies readonly EventDef[];

export type EventName = (typeof ANALYTICS_EVENTS)[number]['name'];

/** Data added to every event besides its own properties (labels: locale keys privacy.sent*). */
export const ALWAYS_SENT: EventProp[] = [
  { name: 'version', values: '0.2.0' },
  { name: 'browser, browserVersion', values: 'chrome 132' },
  { name: 'os, arch', values: 'mac arm64' },
  { name: 'language', values: 'uk-UA' },
  { name: 'url', values: '/www | /mods | /wiki | /account | /extension' },
];

/** Locale keys of what is never sent. */
export const NEVER_SENT = ['privacy.never1', 'privacy.never2', 'privacy.never3', 'privacy.never4'] as const;

/** Areas, in display order, with their locale keys. */
export const AREAS = {
  'Extension': 'privacy.areaExtension',
  'Quick search': 'privacy.areaSearch',
  'Updates': 'privacy.areaUpdates',
  'Mod DB': 'privacy.areaMods',
  'Wiki': 'privacy.areaWiki',
} as const;
