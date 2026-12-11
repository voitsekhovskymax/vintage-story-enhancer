import '../../shared/tokens.css';
import '../../shared/ui.css';
import './style.css';

import { i18n } from '#i18n';
import { bootstrap } from '../../shared/core';
import { addBackToTop, addSearchShortcut } from '../../shared/features';
import { reportWwwCounts } from '../../shared/notify';
import type { Settings } from '../../shared/settings';
import { createThemeToggle } from '../../shared/theme';

export default defineContentScript({
  matches: ['https://www.vintagestory.at/*', 'https://vintagestory.at/*'],
  runAt: 'document_start',
  main() {
    void bootstrap('www', setup);
  },
});

function setup(settings: Settings) {
  addThemeToggle();
  const search = document.querySelector<HTMLInputElement>('#elSearchField');
  if (search) search.placeholder = i18n.t('www.searchPlaceholder');
  if (settings.features.shortcuts) addSearchShortcut(search);
  if (settings.features.backToTop) addBackToTop();
  if (settings.features.notifyBadge) reportWwwCounts();
}

/** Floats in the bottom-left corner, like on the wiki. */
function addThemeToggle() {
  if (document.querySelector('.vse-theme-toggle')) return;
  document.body.append(createThemeToggle('vse-theme-fab'));
}
