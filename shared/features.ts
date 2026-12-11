import { i18n } from '#i18n';
import { track } from './analytics';
import { icon } from './icons';

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
};

/** "/" focuses the given search input (like GitHub/YouTube). */
export function addSearchShortcut(input: HTMLInputElement | null) {
  if (!input) return;
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    e.preventDefault();
    track('search_shortcut_used');
    input.focus();
    input.select();
  });
}

/** Floating button that appears after scrolling down. */
export function addBackToTop() {
  if (document.querySelector('.vse-back-to-top')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vse-back-to-top';
  btn.dataset.vseInjected = '';
  btn.title = btn.ariaLabel = i18n.t('common.backToTop');
  btn.append(icon('arrow-up', 18));
  // Some sites scroll <body> instead of the window (mods: html{overflow:hidden}),
  // so read and reset every possible scroller.
  const scrollers = () => [document.scrollingElement, document.documentElement, document.body];
  const offset = () => Math.max(window.scrollY, ...scrollers().map((el) => el?.scrollTop ?? 0));
  btn.addEventListener('click', () => {
    track('back_to_top_clicked');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    for (const el of scrollers()) el?.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.body.append(btn);
  const update = () => btn.classList.toggle('vse-visible', offset() > 600);
  // capture: scroll events of <body> do not bubble to window
  document.addEventListener('scroll', update, { passive: true, capture: true });
  update();
}

let toastTimer: number | undefined;
export function toast(message: string) {
  let el = document.querySelector<HTMLDivElement>('.vse-toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'vse-toast';
    el.dataset.vseInjected = '';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add('vse-visible');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('vse-visible'), 1800);
}
