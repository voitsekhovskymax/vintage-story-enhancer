import { i18n } from '#i18n';
import { track } from './analytics';
import { icon, type FaName } from './icons';
import { updateSettings, type ThemeMode } from './settings';

const mq = window.matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;
let current: ThemeMode = 'auto';

export const resolveTheme = (mode: ThemeMode) =>
  mode === 'auto' ? (mq.matches ? 'dark' : 'light') : mode;

export function applyTheme(mode: ThemeMode) {
  current = mode;
  root.setAttribute('data-vse-theme', resolveTheme(mode));
  root.setAttribute('data-vse-theme-mode', mode);
  document.querySelectorAll<HTMLButtonElement>('.vse-theme-toggle').forEach(renderToggle);
}

mq.addEventListener('change', () => {
  if (current === 'auto') applyTheme('auto');
});

const ORDER: ThemeMode[] = ['auto', 'light', 'dark'];
const ICONS: Record<ThemeMode, FaName> = { auto: 'adjust', light: 'sun-o', dark: 'moon-o' };

function renderToggle(btn: HTMLButtonElement) {
  const label = i18n.t(`theme.${current}`);
  btn.replaceChildren(icon(ICONS[current], 18));
  btn.title = label;
  btn.setAttribute('aria-label', label);
}

/** A button that cycles system -> light -> dark and persists the choice for all subdomains. */
export function createThemeToggle(extraClass = ''): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `vse-theme-toggle ${extraClass}`.trim();
  btn.dataset.vseInjected = '';
  btn.addEventListener('click', async () => {
    const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length] ?? 'auto';
    track('theme_toggled', { theme: next });
    applyTheme(next); // instant feedback, storage watcher syncs other tabs
    await updateSettings((s) => ({ ...s, theme: next }));
  });
  renderToggle(btn);
  return btn;
}
