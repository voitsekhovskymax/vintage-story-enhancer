// Game version logic for mods.vintagestory.at. Pure and DOM-free (no imports),
// so `node --test` can run it directly (see tests/gameversion.test.mjs).

export type Fit = 'match' | 'branch' | 'other';

export const CACHE_TTL_MS = 86_400_000;

type Parsed = [major: number, minor: number, patch: number, stage: number, stageNo: number];

const VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-(dev|pre|rc)\.(\d+))?$/;
const STABLE_RE = /^\d+\.\d+\.\d+$/;
const STAGE: Record<string, number> = { dev: 0, pre: 1, rc: 2 };

function parse(v: string): Parsed | null {
  const m = VERSION_RE.exec(v.trim());
  if (!m) return null;
  return [+m[1]!, +m[2]!, +m[3]!, m[4] ? STAGE[m[4]]! : 3, m[5] ? +m[5] : 0];
}

function cmp(a: Parsed, b: Parsed): number {
  for (let i = 0; i < 5; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}

/** Negative if a < b, positive if a > b; 0 when equal or either is malformed. */
export function compareVersions(a: string, b: string): number {
  const pa = parse(a);
  const pb = parse(b);
  return pa && pb ? cmp(pa, pb) : 0;
}

/** "1.21.5" -> ["1.21.5", "1.21.5"]; "A - B" (any dash) -> [A, B]; otherwise null. */
export function parseTag(text: string): [string, string] | null {
  const parts = text.replace(/\u00a0/g, ' ').trim().split(/\s+[-\u2013\u2014]\s+/);
  if (parts.length > 2) return null;
  const from = parts[0]!.replace(/^v/, '');
  const to = (parts[1] ?? from).replace(/^v/, '');
  return parse(from) && parse(to) ? [from, to] : null;
}

/** "1.22.7" -> "1.22" */
export function branchOf(v: string): string {
  return v.replace(/^v/, '').split('.').slice(0, 2).join('.');
}

export function releaseFit(tagTexts: string[], latest: string): Fit {
  const l = parse(latest);
  if (!l) return 'other';
  const ranges = tagTexts
    .map(parseTag)
    .filter((r): r is [string, string] => r !== null)
    .map(([a, b]) => [parse(a)!, parse(b)!] as const);
  if (ranges.some(([a, b]) => cmp(a, l) <= 0 && cmp(l, b) <= 0)) return 'match';
  const br = (p: Parsed) => p[0] * 100_000 + p[1];
  if (ranges.some(([a, b]) => br(a) <= br(l) && br(l) <= br(b))) return 'branch';
  return 'other';
}

export function pickLatestStable(names: string[]): string | null {
  let best: string | null = null;
  for (const n of names) {
    if (!STABLE_RE.test(n)) continue;
    if (best === null || compareVersions(n, best) > 0) best = n;
  }
  return best;
}

export function isFresh(fetchedAt: number, now: number): boolean {
  const age = now - fetchedAt;
  return age >= 0 && age < CACHE_TTL_MS;
}

/** Adds mv=<branch> to a mod-list URL, removes it if already set, replaces another branch. */
export function toggleUrl(href: string, branch: string): string {
  const url = new URL(href);
  const active = url.searchParams.get('mv') === branch;
  url.searchParams.delete('mv');
  if (!active) url.searchParams.append('mv', branch);
  return url.toString().replace(/\?$/, '');
}
