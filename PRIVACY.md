# Privacy policy

Vintage Story Enhancer is an unofficial browser extension for the vintagestory.at websites.
This page describes what the extension does with data. It applies to the builds published on the Chrome Web Store, on Firefox Add-ons and in this repository's releases.

Last updated: 2026-12-11.

## Short version

- The extension works only on `vintagestory.at` and its subdomains.
- Your settings and lists stay in your browser.
- Anonymous usage statistics are **off by default**. They are sent only if you allow them, and you can turn them off at any time.
- Nothing is sold, shared for advertising, or used to identify you.

## Data stored in your browser

The extension keeps the following in the browser's extension storage. None of it is sent to the developer:
- settings: theme, the sites and features you switched on or off;
- hidden mods and authors;
- mods in the test pack;
- the mod versions you have already seen, for the "Updated" marks on followed mods;
- your wiki language choice;
- the latest game version and the unread counters shown on the toolbar badge.

Settings and the hidden list use the browser's sync storage. If you have browser sync turned on (Chrome or Firefox account), your browser syncs them between your own devices.

## Network requests

To show its features, the extension requests public pages and APIs of `vintagestory.at`, as a normal visit would:
- the game version list (`mods.vintagestory.at/api/gameversions`), every 6 hours;
- mod pages and lists, for mod lists, hidden authors and quick search;
- the wiki API, for link previews and quick search.

The extension never fetches your notifications or messages. The unread counters are read only from page headers you have already opened.

## Anonymous usage statistics (opt-in)

If you allow statistics on the welcome page, the popup or the privacy page, the extension sends anonymous events. They go to a self-hosted [Umami](https://umami.is) instance at `umami.voitsekh.dev`, run by the developer. Umami is open-source analytics without cookies.

**Never sent:**
- page addresses, page titles or what you search for;
- mod names, user names, your account or e-mail;
- anything you type on the sites;
- a persistent user id.

**Sent with every event:**
- extension version;
- browser and its version;
- operating system and processor type;
- browser language;
- which site the event came from (`/www`, `/mods`, `/wiki`, `/account` or `/extension`), never the page.

**How the server handles requests.** Like any request on the internet, a request reaches the server with your IP address.
- Umami turns the address into an approximate location at country level and does not store the address itself.
- The web server in front of Umami keeps no access logs.
- Requests pass through Cloudflare (CDN), whose own [privacy policy](https://www.cloudflare.com/privacypolicy/) applies.

Turning statistics off stops sending immediately.

### All events

This is the complete list. The extension cannot send an event that is not listed here. The source of truth is [`shared/analytics-events.ts`](shared/analytics-events.ts), and the extension's own privacy page shows the same list.

**Extension**

| Event | When | Data |
|---|---|---|
| `analytics_enabled` | You turn on anonymous statistics (sent once, right after you agree). | `from`: welcome, popup, privacy |
| `extension_updated` | The extension was updated to a new version. | `previous`: 0.2.0 |
| `popup_opened` | You open the extension popup. | - |
| `setting_changed` | You change a setting in the popup. | `setting`: theme, site:wiki, feature:wikiPreviews, statistics ...; `value`: on, off, auto, light, dark |
| `site_active` | You open one of the sites with the extension active (at most once per site per day). | `site`: www, mods, wiki, account |
| `theme_toggled` | You use the theme button on a site. | `site`: www, mods, wiki, account; `theme`: auto, light, dark |
| `search_shortcut_used` | You press / to jump to a site search box. | `site`: www, mods, wiki, account |
| `back_to_top_clicked` | You use the back-to-top button. | `site`: www, mods, wiki, account |

**Quick search**

| Event | When | Data |
|---|---|---|
| `quick_search_opened` | You open quick search (Ctrl/Cmd+K). | `site`: www, mods, wiki, account |
| `quick_search_result_opened` | You open a quick search result. | `source`: wiki, mods, forum, link |

**Updates and notifications**

| Event | When | Data |
|---|---|---|
| `game_update_detected` | A new stable game version was found by the background check. | `version`: 1.22.8 |
| `game_update_opened` | You open the game version notice in the popup. | - |
| `notifications_opened` | You open notifications or messages from the popup. | `target`: forum, messages, mods |

**Mod DB**

| Event | When | Data |
|---|---|---|
| `gv_filter_toggled` | You use the "Only for 1.22.x" chip on the mod list. | `on`: true, false |
| `gv_latest_download_clicked` | You use the "Latest for 1.22.x" download button on a mod page. | - |
| `followed_whats_new_clicked` | You open "What's new" on an updated followed mod. | - |
| `followed_mark_all_seen` | You press "Mark all as seen" in Followed Mods. | `count`: 0, 1, 2 ... |
| `mod_list_copied` | You copy a mod list. | `source`: followed, pack; `format`: commands, readable; `count`: 0, 1, 2 ... |
| `test_pack_changed` | You add or remove mods in the test pack. | `action`: add, remove, clear; `from`: card, page, panel |
| `test_pack_opened` | You open the test pack panel. | - |
| `mod_hidden` | You hide or unhide a mod or an author. | `kind`: mod, author; `action`: hide, unhide |
| `hidden_shown_toggled` | You show or hide the hidden mods on a list. | `shown`: true, false |

**Wiki**

| Event | When | Data |
|---|---|---|
| `wiki_preview_shown` | A link preview card was shown (at most once per page). | - |
| `heading_link_copied` | You copy a link to a wiki heading. | - |
| `wiki_translation_prompt` | You answer the "This page is available in your language" bar. | `action`: open, always, dismiss; `lang`: uk, de, pt-br ... |
| `wiki_translation_redirected` | A page opened in your language automatically. | `lang`: uk, de, pt-br ... |

## Builds from source

A build made from this repository without a `.env` file has no statistics server and never sends anything.

## Contact

Questions and requests: [GitHub issues](https://github.com/voitsekhovskymax/vintage-story-enhancer/issues).
