import { logger } from './logger';

/**
 * Product analytics facade. Event names follow docs/product/metrics-and-analytics.md (object_action, snake_case).
 * In v1 events are logged locally; plug a provider (Amplitude, PostHog, Segment…) in via setAnalyticsProvider.
 */
export type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

interface AnalyticsProvider {
  track(event: string, props?: AnalyticsProps): void;
  identify(userId: string | null, traits?: AnalyticsProps): void;
  screen(name: string, props?: AnalyticsProps): void;
}

let provider: AnalyticsProvider | null = null;

export function setAnalyticsProvider(p: AnalyticsProvider | null): void {
  provider = p;
}

export const analytics = {
  track(event: string, props?: AnalyticsProps) {
    logger.debug('analytics', event, props);
    provider?.track(event, props);
  },
  identify(userId: string | null, traits?: AnalyticsProps) {
    provider?.identify(userId, traits);
  },
  screen(name: string, props?: AnalyticsProps) {
    provider?.screen(name, props);
  },
};
