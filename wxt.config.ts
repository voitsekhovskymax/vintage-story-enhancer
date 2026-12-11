import { defineConfig } from 'wxt';
import postcssConfig from './postcss.config.js';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react', '@wxt-dev/i18n/module', '@wxt-dev/analytics/module'],
  manifest: ({ browser }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // alarms: 6-hourly game version check (background).
    permissions: ['storage', 'alarms'],
    // Same sites the content scripts run on: lets the background read the mod DB API
    // (no CORS there) for the game update check and quick search.
    host_permissions: ['https://*.vintagestory.at/*'],
    // Font Awesome 4.7 for injected icons (style guide: one icon library on every site)
    web_accessible_resources: [
      { resources: ['fonts/*.woff2'], matches: ['https://*.vintagestory.at/*', 'https://vintagestory.at/*'] },
    ],
    action: { default_title: '__MSG_extName__' },
    homepage_url: 'https://github.com/voitsekhovskymax/vintage-story-enhancer',
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              // Permanent AMO add-on ID: never change it after the first upload.
              id: 'vintage-story-enhancer@voitsekh.dev',
              // 140 = first desktop release with data_collection_permissions (also the current ESR).
              strict_min_version: '140.0',
              // Anonymous usage statistics are opt-in (privacy page / popup).
              data_collection_permissions: { required: ['none'], optional: ['technicalAndInteraction'] },
            },
            // Firefox for Android got data_collection_permissions in 142.
            gecko_android: { strict_min_version: '142.0' },
          },
        }
      : {}),
  }),
  // Scope every content-script stylesheet to the extension's <html> attributes.
  vite: () => ({
    css: { transformer: 'postcss', postcss: postcssConfig },
  }),
  zip: {
    artifactTemplate: '{{name}}-{{version}}-{{browser}}.zip',
    sourcesTemplate: '{{name}}-{{version}}-sources.zip',
    // .env (Umami website id, not a secret) goes in so AMO reviewers rebuild identical files.
    includeSources: ['**/*', '.env'],
    // Local-only files (gitignored) must not reach the AMO sources zip.
    excludeSources: ['docs/superpowers/**', 'releases/**', 'store/**', '**/__pycache__/**'],
  },
});
