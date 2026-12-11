import { useEffect, useState } from 'react';
import type { WxtStorageItem } from 'wxt/utils/storage';
import { getSettings, watchSettings, type Settings } from '../../shared/settings';

/** Settings + the resolved theme on <html data-theme>, shared by the popup and the privacy page. */
export function useSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    void getSettings().then(setSettings);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => setDark(mq.matches);
    mq.addEventListener('change', on);
    const off = watchSettings(setSettings);
    return () => { off(); mq.removeEventListener('change', on); };
  }, []);
  const theme = settings?.theme ?? 'auto';
  const resolved = theme === 'auto' ? (dark ? 'dark' : 'light') : theme;
  useEffect(() => { document.documentElement.dataset.theme = resolved; }, [resolved]);
  return settings;
}

/** Live value of a storage item (null until loaded). */
export function useItem<T>(item: WxtStorageItem<T, Record<string, unknown>>): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    void item.getValue().then(setValue);
    return item.watch((v) => setValue(v));
  }, [item]);
  return value;
}
