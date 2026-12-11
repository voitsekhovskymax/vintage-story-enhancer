// Wiki translation memory: which translation to offer on an English page (pure, unit-tested).

export type LangLink = { lang: string; href: string; name: string; percent: number | null };
export type LangPrefs = { lang: string | null; auto: boolean; dismissed: string[] };

/** Offer only translations that are mostly done; open automatically only near-complete ones. */
export const OFFER_MIN = 50;
export const AUTO_MIN = 90;
export const DISMISSED_MAX = 200;

/** "Руда (100% перекладено)" / "Erz (6% translated)" -> 100 / 6. */
export function parsePercent(title: string | null | undefined): number | null {
  const m = /(\d{1,3})\s*%/.exec(title ?? '');
  return m ? Math.min(100, Number(m[1])) : null;
}

/** Same rules as quick search: "uk-UA" -> "uk", "pt-BR" -> "pt-br", English -> null. */
export function normLang(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = code.toLowerCase().replace('_', '-');
  if (c.startsWith('pt-br')) return 'pt-br';
  const base = c.split('-')[0] ?? '';
  return /^[a-z]{2,3}$/.test(base) && base !== 'en' ? base : null;
}

/** The reader's language: their explicit choice, else the wiki interface language, else the browser's. */
export function preferredLang(prefs: LangPrefs, htmlLang: string | null, browserLang: string | null): string | null {
  return prefs.lang ?? normLang(htmlLang) ?? normLang(browserLang);
}

export function pickOffer(links: LangLink[], want: string | null): LangLink | null {
  if (!want) return null;
  const link = links.find((l) => l.lang.toLowerCase() === want);
  if (!link) return null;
  return link.percent === null || link.percent >= OFFER_MIN ? link : null;
}

export function canAutoOpen(link: LangLink, prefs: LangPrefs): boolean {
  return prefs.auto && link.percent !== null && link.percent >= AUTO_MIN;
}

/**
 * Coming from a translation of this same page means the reader chose English
 * on purpose (language bar): no offer, no redirect.
 */
export function cameFromTranslation(referrer: string, pagePath: string): boolean {
  try {
    const r = new URL(referrer);
    if (r.hostname !== 'wiki.vintagestory.at') return false;
    const p = decodeURIComponent(r.pathname);
    return p.startsWith(`${decodeURIComponent(pagePath)}/`) && /\/[a-z]{2,3}(?:-[a-z]+)?$/i.test(p);
  } catch {
    return false;
  }
}

export function dismiss(prefs: LangPrefs, page: string): LangPrefs {
  const dismissed = [page, ...prefs.dismissed.filter((p) => p !== page)].slice(0, DISMISSED_MAX);
  return { ...prefs, dismissed };
}
