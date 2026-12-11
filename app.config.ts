import { umami } from '@wxt-dev/analytics/providers/umami';
import { analyticsEnabledItem } from './shared/settings';

// Anonymous usage statistics (opt-in, see entrypoints/privacy and shared/analytics-events.ts).
// Provider: Umami (privacy-first, cookieless, open source). Without WXT_UMAMI_WEBSITE_ID
// in .env no provider is configured and nothing is ever sent.
const websiteId = import.meta.env.WXT_UMAMI_WEBSITE_ID as string | undefined;

export default defineAppConfig({
  analytics: {
    debug: import.meta.env.DEV,
    enabled: analyticsEnabledItem,
    providers: websiteId
      ? [
          umami({
            apiUrl: (import.meta.env.WXT_UMAMI_API_URL as string | undefined) ?? 'https://cloud.umami.is/api',
            websiteId,
            domain: (import.meta.env.WXT_UMAMI_DOMAIN as string | undefined) ?? 'vintage-story-enhancer.extension',
          }),
        ]
      : [],
  },
});
