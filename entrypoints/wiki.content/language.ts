import { i18n } from '#i18n';
import { track } from '../../shared/analytics';
import { icon } from '../../shared/icons';
import { wikiLanguageItem } from '../../shared/settings';
import {
  cameFromTranslation, canAutoOpen, dismiss, normLang, parsePercent, pickOffer, preferredLang, type LangLink,
} from '../../shared/wikilang';

/**
 * On an English page that has a translation in the reader's language, a bar
 * offers it: Open / Always open / dismiss. "Always" opens near-complete
 * translations automatically. Clicking a language in the wiki's own language
 * bar remembers that language.
 */
export async function addTranslationOffer() {
  const bar = document.querySelector<HTMLElement>('.mw-pt-languages');
  if (!bar) return;
  let prefs = await wikiLanguageItem.getValue();

  // Picking a language in the wiki's bar is an explicit choice: remember it.
  bar.querySelectorAll<HTMLAnchorElement>('.mw-pt-languages-list a[lang]').forEach((a) => {
    a.addEventListener('click', () => {
      const lang = normLang(a.getAttribute('lang'));
      if (lang && lang !== prefs.lang) void wikiLanguageItem.setValue({ ...prefs, lang });
    });
  });

  const selected = bar.querySelector('.mw-pt-languages-selected')?.getAttribute('lang');
  if (selected !== 'en') return;
  const q = new URLSearchParams(location.search);
  if (['action', 'oldid', 'diff', 'curid', 'veaction'].some((k) => q.has(k))) return;
  const page = decodeURIComponent(location.pathname);
  if (cameFromTranslation(document.referrer, location.pathname)) return;

  const links: LangLink[] = [...bar.querySelectorAll<HTMLAnchorElement>('.mw-pt-languages-list a[lang]')].map((a) => ({
    lang: a.getAttribute('lang') ?? '',
    href: a.href,
    name: a.textContent?.trim() ?? '',
    percent: parsePercent(a.title),
  }));
  const want = preferredLang(prefs, document.documentElement.lang, navigator.language);
  const offer = pickOffer(links, want);
  if (!offer) return;

  if (canAutoOpen(offer, prefs)) {
    track('wiki_translation_redirected', { lang: want ?? '' });
    location.replace(offer.href + location.hash);
    return;
  }
  if (prefs.dismissed.includes(page)) return;

  const box = document.createElement('div');
  box.className = 'vse-wl';
  box.dataset.vseInjected = '';
  box.setAttribute('role', 'note');
  box.lang = offer.lang;
  const text = document.createElement('span');
  text.className = 'vse-wl-text';
  text.textContent = offer.percent !== null && offer.percent < 100
    ? i18n.t('wiki.wlAvailablePct', [offer.name, String(offer.percent)])
    : i18n.t('wiki.wlAvailable', [offer.name]);
  const openBtn = document.createElement('a');
  openBtn.className = 'vse-wl-open';
  openBtn.href = offer.href + location.hash;
  openBtn.textContent = i18n.t('wiki.wlOpen');
  const always = document.createElement('button');
  always.type = 'button';
  always.className = 'vse-wl-always';
  always.textContent = i18n.t('wiki.wlAlways');
  always.title = i18n.t('wiki.wlAlwaysTitle');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'vse-wl-close';
  close.title = close.ariaLabel = i18n.t('wiki.wlDismiss');
  close.append(icon('times', 14));
  box.append(icon('language', 16), text, openBtn, always, close);
  bar.before(box);

  const answer = (action: 'open' | 'always' | 'dismiss') => track('wiki_translation_prompt', { action, lang: want ?? '' });
  openBtn.addEventListener('click', () => {
    answer('open');
    if (want && !prefs.lang) void wikiLanguageItem.setValue({ ...prefs, lang: want });
  });
  always.addEventListener('click', async () => {
    answer('always');
    prefs = { ...prefs, lang: want, auto: true };
    await wikiLanguageItem.setValue(prefs);
    location.href = openBtn.href;
  });
  close.addEventListener('click', () => {
    answer('dismiss');
    prefs = dismiss(prefs, page);
    void wikiLanguageItem.setValue(prefs);
    box.remove();
  });
}
