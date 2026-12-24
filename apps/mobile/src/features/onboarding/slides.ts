import type { ConnectorType } from '@echargex/shared';

import { images } from '@/assets/images';

export interface OnboardingSlide {
  /** i18n key prefix in the `onboarding` namespace: `slides.<key>.title|body|highlights`. */
  key: 'discover' | 'filter' | 'operators';
  image: (typeof images.onboarding)[number];
  /** Icons shown next to the highlight bullets (same order as the i18n `highlights` array). */
  highlightIcons: string[];
  /** Connector chips rendered under the copy (slide 2). */
  connectors?: ConnectorType[];
}

export const ONBOARDING_SLIDES: readonly OnboardingSlide[] = [
  {
    key: 'discover',
    image: images.onboarding[0],
    highlightIcons: ['map-marker-multiple-outline', 'check-decagram-outline', 'directions'],
  },
  {
    key: 'filter',
    image: images.onboarding[1],
    highlightIcons: ['lightning-bolt-outline', 'circle-slice-8', 'currency-inr'],
    connectors: ['CCS2', 'TYPE2', 'CHADEMO', 'BHARAT_AC001', 'BHARAT_DC001'],
  },
  {
    key: 'operators',
    image: images.onboarding[2],
    highlightIcons: ['ev-station', 'access-point', 'chart-line'],
  },
];

/** Path the user chose to leave onboarding with (analytics `onboarding_completed.path`). */
export type OnboardingPath = 'driver' | 'vendor' | 'sign_in';
