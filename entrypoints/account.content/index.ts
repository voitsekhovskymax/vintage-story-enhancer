import '../../shared/tokens.css';
import '../../shared/ui.css';
import './style.css';

import { bootstrap } from '../../shared/core';
import { prependIcon, type FaName } from '../../shared/icons';
import type { Settings } from '../../shared/settings';
import { createThemeToggle } from '../../shared/theme';

export default defineContentScript({
  matches: ['https://account.vintagestory.at/*'],
  runAt: 'document_start',
  main() {
    void bootstrap('account', setup);
  },
});

function setup(settings: Settings) {
  const bar = document.querySelector('.menuBar');
  if (bar && !bar.querySelector('.vse-theme-toggle')) {
    const spacer = document.createElement('span');
    spacer.className = 'vse-spacer';
    spacer.dataset.vseInjected = '';
    bar.append(spacer, createThemeToggle());
  }
  markCurrentMenuItem();
  if (settings.features.navIcons) addIcons();
}

/** The site marks Downloads as .active but not Account on /profile: mark the item for the current path. */
function markCurrentMenuItem() {
  if (document.querySelector('.menuBar .menuItem.active')) return;
  const path = location.pathname.replace(/\/+$/, '');
  if (!path) return;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('.menuBar .menuItem a')) {
    if (a.origin === location.origin && a.pathname.replace(/\/+$/, '') === path) {
      a.dataset.vseActive = '';
      return;
    }
  }
}

/**
 * Menu items are matched by URL/text patterns and simply get no icon if nothing matches.
 * Logged-in menu (2026-12-10): Back to Main site, Account (/profile), Downloads, Logout.
 */
function addIcons() {
  const rules: [RegExp, FaName][] = [
    [/vintagestory\.at\/?$|main site/i, 'arrow-left'],
    [/logout|log out|sign out/i, 'sign-out'],
    [/download/i, 'download'],
    [/server/i, 'server'],
    [/2fa|two.?factor|security/i, 'shield'],
    [/password|resetpwd/i, 'key'],
    [/gift|redeem|createaccount|key/i, 'gift'],
    [/setting|profile|account/i, 'cog'],
    [/help|faq|support/i, 'question-circle'],
    [/user|name/i, 'user'],
  ];
  document.querySelectorAll<HTMLAnchorElement>('.menuBar .menuItem a').forEach((a) => {
    const hay = `${a.getAttribute('href') ?? ''} ${a.textContent ?? ''}`;
    const hit = rules.find(([re]) => re.test(hay));
    if (hit) prependIcon(a, hit[1], 16);
  });
}
