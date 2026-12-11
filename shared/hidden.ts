// Hidden mods and authors on the mod DB: pure matching rules (unit-tested, no DOM).

export type HiddenMod = { url: string; assetid?: string; name: string };
export type HiddenAuthor = { hash: string; name: string };
export type Hidden = { mods: HiddenMod[]; authors: HiddenAuthor[] };
/** Mods of a hidden author, read from /list/mod?a=<hash> (urls are aliases or /show/mod/<id>). */
export type AuthorMods = Record<string, { mods: { url: string; name: string }[]; at: number }>;
export type Card = { url: string; name: string };

export const AUTHOR_CACHE_MS = 3 * 24 * 60 * 60 * 1000;

/** Card titles are cut with "..." on lists; compare lower-case, without the ellipsis. */
export function normName(s: string): string {
  return s.replace(/(\.\.\.|…)\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function namesMatch(a: string, b: string): boolean {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  // One of them was cut: accept a long enough common prefix.
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return short.length >= 12 && long.startsWith(short);
}

export const assetIdOf = (url: string) => /^\/show\/mod\/(\d+)(?:[/?#]|$)/.exec(url)?.[1];

export function sameMod(card: Card, mod: HiddenMod): boolean {
  if (card.url === mod.url) return true;
  const id = assetIdOf(card.url);
  return !!id && id === (mod.assetid ?? assetIdOf(mod.url));
}

/** Why a card is hidden, or null. Author matches use the cached mod list (url, else name). */
export function hiddenReason(card: Card, hidden: Hidden, authorMods: AuthorMods): 'mod' | 'author' | null {
  if (hidden.mods.some((m) => sameMod(card, m))) return 'mod';
  for (const a of hidden.authors) {
    const mods = authorMods[a.hash]?.mods ?? [];
    if (mods.some((m) => m.url === card.url || namesMatch(m.name, card.name))) return 'author';
  }
  return null;
}

export function toggleMod(hidden: Hidden, mod: HiddenMod): Hidden {
  const on = hidden.mods.some((m) => m.url === mod.url || (!!mod.assetid && m.assetid === mod.assetid));
  return {
    ...hidden,
    mods: on
      ? hidden.mods.filter((m) => !(m.url === mod.url || (!!mod.assetid && m.assetid === mod.assetid)))
      : [...hidden.mods, mod],
  };
}

export function toggleAuthor(hidden: Hidden, author: HiddenAuthor): Hidden {
  const on = hidden.authors.some((a) => a.hash === author.hash);
  return { ...hidden, authors: on ? hidden.authors.filter((a) => a.hash !== author.hash) : [...hidden.authors, author] };
}

export const isStale = (at: number | undefined, now: number) => !at || now - at > AUTHOR_CACHE_MS;
