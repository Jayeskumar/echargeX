import type { PartnerCategory } from '@echargex/shared';

import { images } from '@/assets/images';
import type { Tone } from '@/theme/tokens';

export interface OnboardingService {
  /** i18n key: `slides.services.services.<key>`. */
  key: 'charging' | 'swap' | 'service' | 'roadside';
  category: PartnerCategory;
  icon: string;
}

export interface OnboardingSlide {
  /** i18n key prefix in the `onboarding` namespace: `slides.<key>.eyebrow|title|body|highlights`. */
  key: 'services' | 'wallet' | 'partners';
  image: (typeof images.onboarding)[number];
  /** Tint of the illustration stage (theme `toneBg`). */
  tone: Tone;
  /** Icons shown next to the highlight bullets (same order as the i18n `highlights` array). */
  highlightIcons: string[];
  /** Category chips rendered under the copy (slide 1). */
  services?: OnboardingService[];
}

export const ONBOARDING_SLIDES: readonly OnboardingSlide[] = [
  {
    key: 'services',
    image: images.onboarding[0],
    tone: 'brand',
    highlightIcons: ['map-marker-multiple-outline', 'calendar-check-outline', 'directions'],
    services: [
      { key: 'charging', category: 'CHARGING_NETWORK', icon: 'ev-station' },
      { key: 'swap', category: 'BATTERY_SWAP', icon: 'battery-sync' },
      { key: 'service', category: 'EV_SERVICE', icon: 'car-wrench' },
      { key: 'roadside', category: 'ROADSIDE_ASSISTANCE', icon: 'tow-truck' },
    ],
  },
  {
    key: 'wallet',
    image: images.onboarding[1],
    tone: 'info',
    highlightIcons: ['contactless-payment', 'currency-inr', 'gift-outline'],
  },
  {
    key: 'partners',
    image: images.onboarding[2],
    tone: 'warning',
    highlightIcons: ['storefront-outline', 'bank-transfer', 'chart-line'],
  },
];

/** Path the user chose to leave onboarding with (analytics `onboarding_completed.path`). */
export type OnboardingPath = 'driver' | 'vendor' | 'sign_in';
