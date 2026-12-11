"""Regenerate PRIVACY.md from shared/analytics-events.ts: python3 tools/privacy_md.py (from the repo root). Update "Last updated" when the text changes."""
import re

src = open('shared/analytics-events.ts').read()
body = src[src.index('export const ANALYTICS_EVENTS'):src.index('] as const')]
rows = []
AREAS = ['Extension', 'Quick search', 'Updates', 'Mod DB', 'Wiki']
AREA_TITLE = {'Updates': 'Updates and notifications'}
for m in re.finditer(r"\{ name: '([a-z_]+)', area: '([^']+)', when: '((?:[^'\\]|\\.)*)'(?:, props: \[(.*?)\])? \},\n", body):
    name, area, when, props = m.groups()
    when = when.replace("\\'", "'")
    data = []
    if props:
        for pm in re.finditer(r"\{ name: '([^']+)', values: '([^']+)' \}|SITE", props):
            if pm.group(0) == 'SITE':
                data.append('`site`: www, mods, wiki, account')
            else:
                data.append(f"`{pm.group(1)}`: {pm.group(2).replace(' | ', ', ')}")
    rows.append((area, name, when, '; '.join(data) or '-'))
assert len(rows) == body.count("area: '"), len(rows)

tbl = ''
for a in AREAS:
    tbl += f"\n**{AREA_TITLE.get(a, a)}**\n\n| Event | When | Data |\n|---|---|---|\n"
    for r in rows:
        if r[0] == a:
            tbl += f"| `{r[1]}` | {r[2]} | {r[3]} |\n"

doc = f'''# Privacy policy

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
{tbl}
## Builds from source

A build made from this repository without a `.env` file has no statistics server and never sends anything.

## Contact

Questions and requests: [GitHub issues](https://github.com/voitsekhovskymax/vintage-story-enhancer/issues).
'''
open('PRIVACY.md', 'w').write(doc)
print(len(rows), 'events')
