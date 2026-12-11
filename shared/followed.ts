// Followed-mod update marks (mods home). Pure and DOM-free so `node --test` can run it.

/** "Latest version: 0.6.0 from 6 days ago" -> "0.6.0" */
export function parseLatestVersion(text: string): string | null {
  const m = /Latest version:\s*(\S+)\s+from\b/i.exec(text.replace(/\s+/g, ' '));
  return m ? m[1]! : null;
}

/**
 * How many changelogs (newest first) to open on a mod page: every release
 * newer than the one seen last, at least 1, at most `cap`.
 */
export function changelogsToOpen(versions: string[], seen: string | null | undefined, cap = 5): number {
  if (!versions.length) return 0;
  const idx = seen ? versions.indexOf(seen) : -1;
  return Math.min(Math.max(idx, 1), cap);
}

/** Splits cards into updated ones and new baselines. `seen` is not modified. */
export function diffFollowed(
  current: Record<string, string>,
  seen: Record<string, string>,
): { updated: Record<string, string>; baseline: Record<string, string> } {
  const updated: Record<string, string> = {};
  const baseline: Record<string, string> = {};
  for (const [id, version] of Object.entries(current)) {
    const was = seen[id];
    if (was === undefined) baseline[id] = version;
    else if (was !== version) updated[id] = was;
  }
  return { updated, baseline };
}
