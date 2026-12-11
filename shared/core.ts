import { trackDaily } from './analytics';
import { addQuickSearch } from './quicksearch-ui';
import { applyTheme } from './theme';
import { loadIconFont } from './icons';
import { enableSnapshots } from './snapshot';
import { getSettings, watchSettings, type Settings, type Site, type ThemeMode } from './settings';

const CACHE_KEY = 'vse:boot';
interface BootCache { enabled: boolean; theme: ThemeMode }

function readCache(): BootCache | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
  } catch {
    return null;
  }
}
function writeCache(c: BootCache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch {
    /* storage may be blocked */
  }
}

function activate(site: Site, theme: ThemeMode) {
  document.documentElement.setAttribute('data-vse-site', site);
  applyTheme(theme);
}
function deactivate() {
  const r = document.documentElement;
  r.removeAttribute('data-vse-site');
  r.removeAttribute('data-vse-theme');
  r.removeAttribute('data-vse-theme-mode');
  document.querySelectorAll('[data-vse-injected]').forEach((el) => el.remove());
}

export const onReady = (fn: () => void) =>
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn();

/**
 * Runs at document_start:
 *  1. applies the last known state synchronously (from page localStorage) to avoid a flash,
 *  2. loads real settings from extension storage,
 *  3. runs the site's enhancements once the DOM is ready.
 */
export async function bootstrap(site: Site, setup: (settings: Settings) => void) {
  enableSnapshots(site); // dev builds only
  const cached = readCache();
  if (cached?.enabled !== false) activate(site, cached?.theme ?? 'auto');

  const settings = await getSettings();
  const enabled = settings.sites[site];
  writeCache({ enabled, theme: settings.theme });

  let running = enabled;
  if (!enabled) {
    deactivate();
  } else {
    activate(site, settings.theme);
    loadIconFont();
    onReady(() => {
      setup(settings);
      if (settings.features.quickSearch) addQuickSearch();
      trackDaily('site_active', { site }, site);
    });
  }

  watchSettings((s) => {
    writeCache({ enabled: s.sites[site], theme: s.theme });
    if (!s.sites[site]) {
      if (running) deactivate();
      running = false;
      return;
    }
    if (!running) {
      // Re-enabled: simplest reliable way to re-run all enhancements.
      location.reload();
      return;
    }
    applyTheme(s.theme);
  });
}
