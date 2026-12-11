// Pure helpers for the Ctrl/Cmd+K quick search (no DOM, no extension APIs: unit-tested).

export type WikiHit = { title: string; url: string; lang: string | null };

const LANG_SUFFIX = /\/([a-z]{2,3}(?:-[a-z]{2,4})?)$/;

/** "Ore/pt-br" -> { base: "Ore", lang: "pt-br" }; titles without a language suffix -> lang null. */
export function splitLangTitle(title: string): { base: string; lang: string | null } {
  const m = title.match(LANG_SUFFIX);
  return m ? { base: title.slice(0, -m[0].length), lang: m[1]! } : { base: title, lang: null };
}

/**
 * MediaWiki opensearch: [query, titles[], descriptions[], urls[]].
 * Translation subpages are kept only in the reader's language (`lang`), and a
 * translation replaces its English page in the list.
 */
export function parseOpenSearch(body: string, lang: string | null, limit = 6): WikiHit[] {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return [];
  }
  if (!Array.isArray(data) || !Array.isArray(data[1]) || !Array.isArray(data[3])) return [];
  const titles = data[1] as unknown[];
  const urls = data[3] as unknown[];
  const want = lang?.toLowerCase() ?? null;
  const hits: WikiHit[] = [];
  titles.forEach((t, i) => {
    const title = String(t);
    const url = String(urls[i] ?? '');
    if (!url.startsWith('https://wiki.vintagestory.at/')) return;
    const { base, lang: l } = splitLangTitle(title);
    if (l && l !== want) return;
    if (l) {
      const en = hits.findIndex((h) => h.title === base && !h.lang);
      if (en >= 0) { hits[en] = { title: base, url, lang: l }; return; }
      if (hits.some((h) => h.title === base)) return;
      hits.push({ title: base, url, lang: l });
      return;
    }
    if (hits.some((h) => h.title === title)) return;
    hits.push({ title, url, lang: null });
  });
  return hits.slice(0, limit);
}
