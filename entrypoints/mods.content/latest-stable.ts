import { isFresh, pickLatestStable } from '../../shared/gameversion';
import { latestStableItem } from '../../shared/settings';

/**
 * Latest stable game version ("1.22.7"), cached for 24 h in local storage.
 * Same-origin request to the mod DB's public API. On failure the stale cache
 * is used; with no cache at all the caller gets null and decorates nothing.
 */
export async function getLatestStable(): Promise<string | null> {
  const cached = await latestStableItem.getValue();
  if (cached && isFresh(cached.fetchedAt, Date.now())) return cached.version;
  try {
    const res = await fetch(`${location.origin}/api/gameversions`, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { gameversions?: { name?: unknown }[] };
    const names = (json.gameversions ?? []).map((g) => g.name).filter((n): n is string => typeof n === 'string');
    const version = pickLatestStable(names);
    if (!version) throw new Error('no stable version in response');
    await latestStableItem.setValue({ version, fetchedAt: Date.now() });
    return version;
  } catch (e) {
    console.warn('[VSE] game versions:', e);
    return cached?.version ?? null;
  }
}
