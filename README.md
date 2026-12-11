# Vintage Story Enhancer

Unofficial browser extension for the **vintagestory.at** websites: the forum (`www`), the mod database (`mods`), the wiki (`wiki`) and the account pages (`account`).
It gives them a consistent modern look with a dark mode, and adds tools for finding, following and installing mods.

> Not affiliated with or endorsed by Anego Studios. "Vintage Story" is a trademark of its owners.

Chrome (Manifest V3) and Firefox (Manifest V2, 140+; Android 142+). The UI is in 25 languages.

![Mod database with Vintage Story Enhancer](store/images/1-mod-database.jpg)

| | |
|---|---|
| ![Mod page in dark mode](store/images/2-mod-page-dark.jpg) | ![Quick search (Ctrl/Cmd+K) on the wiki](store/images/3-quick-search.jpg) |
| ![Wiki page](store/images/4-wiki.jpg) | ![Extension settings](store/images/5-settings.jpg) |

## Features

Every site and every feature can be switched off in the popup.

**All sites**
- Restyle with light, dark or system theme. The theme is shared across subdomains, and the page does not flash when it loads.
- `Ctrl/Cmd + K` quick search across wiki pages and mods. `/` focuses the site's own search.
- A badge on the toolbar icon shows unread notifications and new game versions. Counts are read from the page header you already have open, never fetched in the background.

**Mod database**
- Game version hints: shows which release fits the latest stable game version.
- "Updated" marks on followed mods, with a "What's new" link that opens the newer changelogs.
- Mod lists: copy a set of mods as `/moddb install` commands or as a readable list. There is a test-pack basket for trying mods together.
- Hide mods or whole authors from lists, with a one-click "show hidden".

**Wiki**
- Link preview cards on hover.
- Sticky header rows on long tables.
- An offer to open the translated page in your language, or to open it automatically.
- Copy-link buttons on headings, and back-to-top.

## Privacy

- **No browsing data:** the extension reads only vintagestory.at pages, and it keeps its settings in browser storage.
- **Opt-in statistics:** anonymous usage statistics are off by default. They are sent to a self-hosted [Umami](https://umami.is) instance only if you allow them.
- **Event list:** the extension's privacy page lists every event and what it carries. The source is [`shared/analytics-events.ts`](shared/analytics-events.ts). No URLs, page titles, search text, names or ids are ever sent.
- **Builds from source:** a build without a `.env` file sends nothing at all.

Full details: [PRIVACY.md](PRIVACY.md).

## Support

Found a bug or have an idea? [Open an issue](https://github.com/voitsekhovskymax/vintage-story-enhancer/issues). The popup links there too ("Report a problem").

## Build from source

Requirements: Node.js 20+ and npm.

```bash
npm ci
npm run build            # Chrome  -> .output/chrome-mv3/
npm run build:firefox    # Firefox -> .output/firefox-mv2/
npm run zip:all          # store zips + sources zip in .output/
```

Load the build unpacked:
- **Chrome:** open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick `.output/chrome-mv3`.
- **Firefox:** open `about:debugging`, go to "This Firefox" → "Load Temporary Add-on", and pick `.output/firefox-mv2/manifest.json`.

Statistics are configured only through `.env`; see [`.env.example`](.env.example). Without that file, no statistics code sends anything.

## Development

```bash
npm run dev              # Chrome with hot reload
npm run dev:firefox
npm run compile          # type-check
npm test                 # unit tests (Node built-in runner)
```

Stack: [WXT](https://wxt.dev), React 19 (popup and privacy page), TypeScript, plain CSS.

```
entrypoints/
  www.content/ mods.content/ wiki.content/ account.content/   one content script per site
  background.ts     game version check, toolbar badge, quick search fetches, statistics
  popup/            settings popup (React)
  privacy/          privacy page with the list of statistics events
shared/             settings, theme, tokens.css, ui.css, pure logic (tested in tests/)
locales/            UI strings; en.yml is the source
docs/styleguide/    cross-site component spec the restyle follows
tools/              page snapshot and Chrome DevTools helpers for checking changes
```

How styling is scoped:
- **Scoping:** at build time every content stylesheet is rewritten so that each selector starts with `html[data-vse-site="<site>"]`.
- **Switching a site off:** the content script sets that attribute at `document_start` and removes it when the site is off. The original styles then come back without a reload.
- **Dark mode:** selectors use `html[data-vse-theme="dark"]`.

[CLAUDE.md](CLAUDE.md) has detailed architecture notes for each feature.

### Translations

`locales/en.yml` is the source. To add or fix a language, edit `locales/<code>.yml`; a missing key falls back to English. Pull requests with translation fixes are welcome.

## Third-party

- [Font Awesome 4.7](https://fontawesome.com/v4/) font (SIL OFL 1.1, see [`public/fonts/LICENSE-FontAwesome.txt`](public/fonts/LICENSE-FontAwesome.txt)).
- [Lucide](https://lucide.dev) icons in the popup (ISC).

## License

[MIT](LICENSE)
