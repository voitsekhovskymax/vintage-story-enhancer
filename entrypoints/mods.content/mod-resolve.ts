import { pickRelease, type ReleaseRow, type Resolved } from '../../shared/modlists';

/** Name, asset id and release rows (newest first) of a mod page. */
export function readModDoc(doc: Document): { name: string; assetid: string | null; rows: ReleaseRow[] } {
  const spans = doc.querySelectorAll('main .edit-asset > h2 > span');
  const name = spans[spans.length - 1]?.textContent?.trim() ?? '';
  let assetid: string | null = null;
  for (const s of doc.querySelectorAll('script:not([src])')) {
    const m = /\bassetid\s*=\s*(\d+)\s*;/.exec(s.textContent ?? '');
    if (m) { assetid = m[1]!; break; }
  }
  const rows = [...doc.querySelectorAll<HTMLTableRowElement>('table.release-table tbody tr[data-assetid]:not(.retracted)')]
    .map((tr) => ({
      version: tr.cells[0]?.textContent?.trim() ?? '',
      modid: tr.cells[1]?.textContent?.trim() ?? '',
      tags: [...tr.querySelectorAll('.tag')].map((t) => t.textContent ?? ''),
    }))
    .filter((r) => r.version && r.modid);
  return { name, assetid, rows };
}

const cache = new Map<string, Promise<Resolved>>();

/** Resolves one mod by its page path ("/betterruins", "/show/mod/38761"). */
export function resolveMod(url: string, latest: string, fallbackName = ''): Promise<Resolved> {
  const key = `${url}|${latest}`;
  let p = cache.get(key);
  if (!p) {
    p = (async (): Promise<Resolved> => {
      try {
        let doc: Document = document;
        if (url !== location.pathname) {
          const res = await fetch(`${location.origin}${url}`, { credentials: 'same-origin' }); // drafts and own mods need the session
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        }
        const { name, rows } = readModDoc(doc);
        return { name: name || fallbackName, url, ...pickRelease(rows, latest) };
      } catch {
        cache.delete(key); // try again next time
        return { name: fallbackName, url, release: null, fit: null, error: true };
      }
    })();
    cache.set(key, p);
  }
  return p;
}

/** One request at a time, so the mod DB is never hit in parallel. */
export async function resolveAll(
  items: { url: string; name: string }[],
  latest: string,
  onProgress: (done: number, total: number) => void,
): Promise<Resolved[]> {
  const out: Resolved[] = [];
  for (const [i, it] of items.entries()) {
    onProgress(i, items.length);
    out.push(await resolveMod(it.url, latest, it.name));
  }
  onProgress(items.length, items.length);
  return out;
}
