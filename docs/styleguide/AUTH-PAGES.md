# Styling pages behind a login

Claude has no account on vintagestory.at, so pages that need one (mod editing,
release upload, notifications, account settings, forum posting) are styled from
**snapshots** taken by the owner and rendered offline with the extension's CSS.

## 1. Capture (owner)

1. Run `npm run dev` and load `.output/chrome-mv3-dev` unpacked. Snapshots exist only
   in dev builds; production builds do not contain the code.
2. Open the page logged in. Bring it to the state that needs styling: open the
   dropdown, show the validation error, switch the tab, and so on.
3. Press **Alt+Shift+S**. The browser downloads `vse-<site>-<path>.html`, and a toast
   confirms it.
4. Take one snapshot per state, in either theme. The renderer applies both themes.
5. Move the files to `docs/styleguide/fixtures/<site>/`, or tell Claude they are
   in `~/Downloads`.

What a snapshot contains: the live DOM after the site's scripts and our
enhancements ran, including form state and same-origin editor iframes saved as
`srcdoc`.

What it removes:
- scripts and inline handlers;
- `nonce` and `integrity` attributes;
- `<meta http-equiv>` and CSRF/token meta tags;
- hidden input values and passwords;
- e-mail addresses (replaced with `user@example.com`);
- key/token/session query parameters in URLs.

Usernames and mod names stay, because they are public on the site anyway. Skim
the file before sharing it outside this machine.

## 2. Render (Claude)

```sh
python3 tools/snap.py docs/styleguide/fixtures/mods/vse-mods-edit-mod.html            # light + dark PNGs
python3 tools/snap.py https://mods.vintagestory.at/show/mod/38761 --js --width 1000   # public pages too
```

The renderer:
- injects the built content CSS (`.output/chrome-mv3-dev`, otherwise `.output/chrome-mv3`)
  and the icon font;
- sets `html[data-vse-site][data-vse-theme]`;
- themes editor iframes the way `shared/frames.ts` does;
- screenshots with headless Chrome.

The site's own stylesheets load live from the `<base>` URL.

`--js` keeps site scripts. Use it for live URLs and for fixtures that build widgets
at runtime, such as `fixtures/mods/tinymce-comment.html`.

## 3. Fix loop

1. Render the page in both themes and compare it against the style guide (`spec.py`)
   and the layer and menu rules in CLAUDE.md.
2. Fix the site's CSS. Selectors must also exist on public pages, or be specific to
   the snapshot's markup. Never key styles on a username or an id.
3. Re-render. Then ask the owner to reload the extension and check the real page.
   Snapshots don't run our JS again and can't show hover or focus states.
4. Keep the snapshot in `fixtures/` as the regression reference for that page.
