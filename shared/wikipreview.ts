// Wiki link previews: pure helpers (no DOM), tested by tests/wikipreview.test.mjs.

/** Namespaces that never get a preview (Special:MyLanguage/... is unwrapped first). */
const SKIP_NS = /^(special|file|image|media|category|template|user|mediawiki|module|translations|gadget|gadget_definition|widget)(_talk)?:|^[^:/]*_?talk:/i;

/**
 * Wiki article title for a link, or null when it should not get a preview.
 * Handles "/Title", "/Special:MyLanguage/Title", "/index.php?title=Title" and
 * same-origin absolute URLs, resolved against `base` (the page URL); drops
 * "#fragment"; edit/history links are skipped.
 */
export function previewTitle(href: string, base: string): string | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (url.origin !== new URL(base).origin) return null;
  let title: string | null;
  if (url.pathname === '/index.php') {
    if (url.searchParams.has('action') || url.searchParams.has('oldid') || url.searchParams.has('diff')) return null;
    title = url.searchParams.get('title');
  } else {
    if (url.search) return null;
    try {
      title = decodeURIComponent(url.pathname.slice(1));
    } catch {
      return null;
    }
  }
  if (!title) return null;
  title = title.replace(/^Special:MyLanguage\//i, '');
  if (!title || SKIP_NS.test(title)) return null;
  return title.replace(/ /g, '_');
}

/**
 * Collapses whitespace, drops leftover Translate markup some pages show as text
 * ("<translate>", "<!--T:3-->"), and trims to `max` characters at a word boundary.
 */
export function clipText(text: string, max = 280): string {
  const t = text.replace(/<\/?translate>|<!--T:\d+-->/gi, ' ').replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`;
}
