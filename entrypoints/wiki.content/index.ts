import '../../shared/tokens.css';
import { track } from '../../shared/analytics';
import '../../shared/ui.css';
import './style.css';

import { i18n } from '#i18n';
import { bootstrap } from '../../shared/core';
import { addBackToTop, addSearchShortcut, toast } from '../../shared/features';
import { icon, prependIcon, type FaName } from '../../shared/icons';
import type { Settings } from '../../shared/settings';
import { createThemeToggle } from '../../shared/theme';
import { addTranslationOffer } from './language';
import { addLinkPreviews } from './previews';
import { addStickyTableHeaders } from './sticky-tables';

export default defineContentScript({
  matches: ['https://wiki.vintagestory.at/*'],
  runAt: 'document_start',
  main() {
    void bootstrap('wiki', setup);
  },
});

function setup(settings: Settings) {
  addThemeToggle();
  const search = document.querySelector<HTMLInputElement>('#searchInput');
  if (search) search.placeholder = i18n.t('wiki.searchPlaceholder');
  if (settings.features.shortcuts) addSearchShortcut(search);
  if (settings.features.backToTop) addBackToTop();
  if (settings.features.headingLinks) addHeadingLinks();
  if (settings.features.wikiPreviews) addLinkPreviews();
  if (settings.features.stickyTables) addStickyTableHeaders();
  if (settings.features.wikiLanguage) void addTranslationOffer();
  if (settings.features.navIcons) addNavIcons();
  markCurrentNavItem();
}

/** The theme toggle floats in the bottom-left corner of the viewport. */
function addThemeToggle() {
  if (document.querySelector('.vse-theme-toggle')) return;
  document.body.append(createThemeToggle('vse-theme-fab'));
}

/** Icon sizes from the style guide: nav/sidebar/tabs 16 (fixed width), menus 14, header 18. */
const NAV_ICONS: Record<string, FaName> = {
  // sidebar: Navigation
  'n-mainpage-description': 'home',
  'n-recentchanges': 'clock-o',
  'n-randompage': 'random',
  'n-help-mediawiki': 'question-circle',
  // sidebar: VS related links
  'n-website': 'globe',
  'n-discord': 'comments-o',
  'n-forum': 'comment-o',
  'n-devlog': 'book',
  'n-vsmoddb': 'puzzle-piece',
  // sidebar: Community portal
  'n-noticeboard': 'bullhorn',
  'n-editing-the-wiki': 'pencil-square-o',
  'n-style-guide': 'paint-brush',
  'n-translating-the-wiki': 'language',
  'n-editing-the-modding-section': 'wrench',
  // sidebar: Tools / page tools
  't-specialpages': 'star-o',
  't-whatlinkshere': 'link',
  't-recentchangeslinked': 'exchange',
  't-print': 'print',
  't-permalink': 'chain',
  't-info': 'info-circle',
  't-pagelog': 'list-alt',
  't-cargopagevalueslink': 'database',
  // page tabs
  'ca-nstab-main': 'file-text-o',
  'ca-nstab-special': 'star-o',
  'ca-nstab-category': 'tags',
  'ca-nstab-image': 'image',
  'ca-nstab-help': 'question-circle',
  'ca-nstab-modding': 'code',
  'ca-talk': 'comments-o',
  'ca-view': 'eye',
  'ca-edit': 'pencil',
  'ca-ve-edit': 'pencil',
  'ca-viewsource': 'code',
  'ca-history': 'history',
};

const MENU_ICONS: Record<string, FaName> = {
  'pt-uls': 'language',
  'pt-createaccount': 'user-plus',
  'pt-login': 'sign-in',
  'pt-userpage': 'user',
  'pt-mytalk': 'comments-o',
  'pt-preferences': 'cog',
  'pt-watchlist': 'star-o',
  'pt-mycontris': 'list-ul',
  'pt-logout': 'sign-out',
};

/** FA icons on sidebar links, page tabs and the personal menu, matched by MediaWiki's stable element IDs. */
function addNavIcons() {
  for (const [id, name] of Object.entries(NAV_ICONS)) {
    prependIcon(document.querySelector(`#${id} > a`), name, 16);
  }
  for (const [id, name] of Object.entries(MENU_ICONS)) {
    prependIcon(document.querySelector(`#${id} > a`), name, 14);
  }
  // personal-menu trigger in the header (replaces Timeless's grey user SVG)
  const personal = document.querySelector('#personal > h2');
  if (personal && !personal.querySelector('.vse-icon')) personal.prepend(icon('user-circle-o', 18));
  // External sidebar links get a trailing marker
  document.querySelectorAll('#mw-site-navigation a[href^="http"]').forEach((a) => {
    if (!a.querySelector('.vse-icon-trailing')) a.append(icon('external-link', 12, 'vse-icon-trailing'));
  });
}

/** Sidebar links to the current page get aria-current (active state: accent-soft, 600). */
function markCurrentNavItem() {
  const here = location.origin + location.pathname + location.search;
  document.querySelectorAll<HTMLAnchorElement>('.sidebar-chunk li a[href]').forEach((a) => {
    if (a.href.split('#')[0] === here) a.setAttribute('aria-current', 'page');
  });
}

/**
 * A small "copy link" button next to every section heading.
 * Supports both the legacy markup (<h2><span class="mw-headline" id>) and the
 * MediaWiki 1.43+ markup (<div class="mw-heading"><h2 id>).
 */
function addHeadingLinks() {
  const root = document.querySelector('#mw-content-text .mw-parser-output');
  if (!root) return;
  root.querySelectorAll<HTMLElement>('h2, h3, h4').forEach((h) => {
    const id = h.querySelector<HTMLElement>('.mw-headline[id]')?.id || h.id;
    if (!id || h.querySelector('.vse-heading-link')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vse-heading-link';
    btn.dataset.vseInjected = '';
    btn.title = btn.ariaLabel = i18n.t('common.copyLink');
    btn.append(icon('link', 14));
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const url = `${location.origin}${location.pathname}${location.search}#${encodeURIComponent(id)}`;
      history.replaceState(null, '', `#${id}`);
      try {
        await navigator.clipboard.writeText(url);
        track('heading_link_copied');
        toast(i18n.t('common.copied'));
      } catch {
        /* clipboard may be denied; the URL hash was still updated */
      }
    });
    h.append(btn);
  });
}
