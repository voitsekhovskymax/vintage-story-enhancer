// Mod lists (followed mods export, test pack): pure helpers, tested by tests/modlists.test.mjs.
import { branchOf, releaseFit, type Fit } from './gameversion.ts';

export type ReleaseRow = { version: string; modid: string; tags: string[] };
export type Resolved = { name: string; url: string; release: ReleaseRow | null; fit: Fit | null; error?: boolean };
export type PackItem = { url: string; assetid?: string; name: string; logo?: string; addedAt: number };

/** Rows are newest first: newest release made for `latest`, else newest for its branch. */
export function pickRelease(rows: ReleaseRow[], latest: string): { release: ReleaseRow | null; fit: Fit | null } {
  if (!rows.length) return { release: null, fit: null };
  const fits = rows.map((r) => releaseFit(r.tags, latest));
  for (const want of ['match', 'branch'] as const) {
    const i = fits.indexOf(want);
    if (i >= 0) return { release: rows[i]!, fit: want };
  }
  return { release: null, fit: 'other' };
}

/** `/moddb install <modid> <version>` per mod that has a usable release. */
export function formatCommands(list: Resolved[]): string {
  return list
    .filter((m) => m.release)
    .map((m) => `/moddb install ${m.release!.modid} ${m.release!.version}`)
    .join('\n');
}

export function formatReadable(list: Resolved[], latest: string, origin: string): string {
  const branch = `${branchOf(latest)}.x`;
  return list
    .map((m) => {
      let what: string;
      if (m.error) what = 'could not load';
      else if (!m.release) what = `no release for ${branch}`;
      else what = `${m.release.version} (for ${m.fit === 'match' ? latest : branch})`;
      return `${m.name} — ${what} — ${origin}${m.url}`;
    })
    .join('\n');
}

export function findPackItem(pack: PackItem[], key: { url: string; assetid?: string | null }): PackItem | undefined {
  return pack.find((p) => p.url === key.url || (!!key.assetid && p.assetid === key.assetid));
}

/** Removes the matching item, or appends `item` when there is none. */
export function togglePackItem(pack: PackItem[], item: PackItem): PackItem[] {
  const found = findPackItem(pack, item);
  return found ? pack.filter((p) => p !== found) : [...pack, item];
}
