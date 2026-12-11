#!/usr/bin/env python3
"""Render a vintagestory.at page with the extension's CSS, without a browser profile.

    python3 tools/snap.py <snapshot.html | https://url> [--theme dark|light|both]
                          [--width 1280] [--height 2200] [--out DIR] [--js]

Input is either a snapshot saved with Alt+Shift+S in a dev build (pages behind a
login, see docs/styleguide/AUTH-PAGES.md) or a public URL. Output is one PNG per
theme, from headless Chrome.

The page gets the built content CSS of its site (.output/chrome-mv3-dev, falling
back to .output/chrome-mv3; run `npm run dev` or `npm run build` first), the
bundled icon font, and html[data-vse-site][data-vse-theme]. The extension's JS
does not run: snapshots already contain its DOM changes; for live URLs only the
CSS is checked. Editor iframes saved as srcdoc get the same token-based style the
extension writes into them (shared/frames.ts), approximated here from tokens.css.

Site scripts are stripped from live URLs unless --js is given (snapshots have none).
"""
from __future__ import annotations

import argparse
import base64
import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHROME = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    shutil.which('google-chrome') or '',
    shutil.which('chromium') or '',
]
SITES = {'www': 'www', 'mods': 'mods', 'wiki': 'wiki', 'account': 'account'}


def chrome() -> str:
    for c in CHROME:
        if c and Path(c).exists():
            return c
    sys.exit('Chrome not found')


def load(src: str) -> tuple[str, str]:
    """Return (html, url)."""
    if re.match(r'https?://', src):
        req = urllib.request.Request(src, headers={'User-Agent': 'Mozilla/5.0 (vse-snap)'})
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read().decode('utf-8', 'replace'), src
    text = Path(src).read_text(encoding='utf-8')
    m = re.search(r'url:\s*(\S+)', text[:600])
    base = re.search(r'<base href="([^"]+)"', text)
    return text, (base.group(1) if base else m.group(1) if m else '')


def site_of(url: str, text: str) -> str:
    m = re.search(r'https?://(?:www\.)?(\w+)\.vintagestory\.at', url) or re.search(r'data-vse-site="(\w+)"', text)
    host = m.group(1) if m else ''
    if re.match(r'https?://vintagestory\.at', url):
        host = 'www'
    if host not in SITES:
        sys.exit(f'Cannot tell the site from {url!r}')
    return host


def content_css(site: str) -> str:
    for out in ('chrome-mv3-dev', 'chrome-mv3'):
        f = ROOT / '.output' / out / 'content-scripts' / f'{site}.css'
        if f.exists():
            return f.read_text(encoding='utf-8')
    sys.exit('No built CSS: run `npm run dev` or `npm run build` first')


def font_face() -> str:
    data = base64.b64encode((ROOT / 'public/fonts/fontawesome-webfont.woff2').read_bytes()).decode()
    return f'@font-face{{font-family:"VSE FontAwesome";src:url(data:font/woff2;base64,{data}) format("woff2");font-display:block}}'


def tokens(theme: str) -> dict[str, str]:
    """--vse-* values for a theme, parsed from shared/tokens.css (light block, then dark overrides)."""
    css = (ROOT / 'shared/tokens.css').read_text(encoding='utf-8')
    blocks = re.findall(r'([^{}]+)\{([^{}]*)\}', css)
    vals: dict[str, str] = {}
    for want_dark in (False, True):
        if want_dark and theme != 'dark':
            break
        for sel, body in blocks:
            if ('dark' in sel) == want_dark:
                vals.update({k: v.strip() for k, v in re.findall(r'--vse-([\w-]+)\s*:\s*([^;]+);', body)})
    # resolve var() references one level deep
    for k, v in vals.items():
        vals[k] = re.sub(r'var\(--vse-([\w-]+)\)', lambda m: vals.get(m.group(1), m.group(0)), v)
    return vals


def frame_css(theme: str) -> str:
    t = tokens(theme)
    g = lambda k: t.get(k, 'inherit')
    return f"""html{{background:{g('surface')};color-scheme:{theme}}}
body.mce-content-body{{background:{g('surface')};color:{g('text')};font-family:{g('font')};font-size:15px;line-height:1.6;margin:12px 14px}}
.mce-content-body a{{color:{g('link')}}}
.mce-content-body blockquote,.mce-content-body .spoiler{{background:{g('surface-2')};border-color:{g('border-strong')}}}
.mce-content-body code,.mce-content-body pre{{background:{g('surface-3')};color:{g('text')}}}"""


def prepare(text: str, url: str, site: str, theme: str, keep_js: bool) -> str:
    if not keep_js:
        text = re.sub(r'<script\b[^>]*>.*?</script>', '', text, flags=re.S | re.I)
    text = re.sub(r'<meta[^>]+http-equiv[^>]*>', '', text, flags=re.I)

    def html_tag(m: re.Match) -> str:
        attrs = re.sub(r'\sdata-vse-[\w-]+="[^"]*"', '', m.group(1))
        return f'<html{attrs} data-vse-site="{site}" data-vse-theme="{theme}" data-vse-theme-mode="{theme}">'

    text = re.sub(r'<html\b([^>]*)>', html_tag, text, count=1, flags=re.I)
    inject = f'<style id="vse-content-css">{font_face()}\n{content_css(site)}</style>'
    if url and '<base ' not in text:
        inject = f'<base href="{html.escape(url)}">' + inject
    # Chrome adds content-script CSS before the page's own sheets.
    text = re.sub(r'(<head\b[^>]*>)', lambda m: m.group(1) + inject, text, count=1, flags=re.I)

    fcss = frame_css(theme)

    def srcdoc(m: re.Match) -> str:
        doc = html.unescape(m.group(1))
        doc = re.sub(r'</head>', f'<style>{fcss}</style></head>', doc, count=1, flags=re.I)
        return f'srcdoc="{html.escape(doc, quote=True)}"'

    text = re.sub(r'srcdoc="([^"]*)"', srcdoc, text)
    if keep_js:
        # Live editors build their iframe at runtime: theme it the way shared/frames.ts does.
        poll = ('<script>(function(){var css=%s,n=0;(function t(){document.querySelectorAll('
                '"iframe.tox-edit-area__iframe").forEach(function(f){var d=f.contentDocument;'
                'if(d&&d.body&&d.body.classList.contains("mce-content-body")&&!d.getElementById("vse-frame-style")){'
                'var s=d.createElement("style");s.id="vse-frame-style";s.textContent=css;d.head.append(s);}});'
                'if(++n<60)setTimeout(t,100);})();})();</script>') % json.dumps(fcss)
        text = re.sub(r'</body>', lambda m: poll + m.group(0), text, count=1, flags=re.I)
    return text


def shoot(page: Path, png: Path, width: int, height: int):
    with tempfile.TemporaryDirectory() as profile:
        subprocess.run(
            [chrome(), '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
             f'--user-data-dir={profile}', f'--window-size={width},{height}',
             '--virtual-time-budget=8000', f'--screenshot={png}', page.as_uri()],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90,
        )


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src')
    ap.add_argument('--theme', default='both', choices=['dark', 'light', 'both'])
    ap.add_argument('--width', type=int, default=1280)
    ap.add_argument('--height', type=int, default=2200)
    ap.add_argument('--out', default=None, help='output dir (default: next to the snapshot, or ./snaps)')
    ap.add_argument('--js', action='store_true', help='keep site scripts (live URLs)')
    a = ap.parse_args()

    text, url = load(a.src)
    site = site_of(url, text)
    out = Path(a.out) if a.out else (Path(a.src).parent if Path(a.src).exists() else Path('snaps'))
    out.mkdir(parents=True, exist_ok=True)
    stem = Path(a.src).stem if Path(a.src).exists() else re.sub(r'\W+', '-', url.split('//', 1)[-1]).strip('-')

    for theme in (['light', 'dark'] if a.theme == 'both' else [a.theme]):
        with tempfile.NamedTemporaryFile('w', suffix='.html', delete=False, encoding='utf-8') as f:
            f.write(prepare(text, url, site, theme, a.js))
            page = Path(f.name)
        png = out / f'{stem}.{theme}.png'
        try:
            shoot(page, png, a.width, a.height)
        finally:
            page.unlink(missing_ok=True)
        print(png)


if __name__ == '__main__':
    main()
