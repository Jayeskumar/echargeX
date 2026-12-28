import {
  ACCESS_TYPE_META,
  ACCESS_TYPES,
  AMENITIES,
  AMENITY_META,
  CONNECTOR_META,
  CONNECTOR_STATUS_META,
  CONNECTOR_STATUSES,
  CONNECTOR_TYPES,
  ISSUE_CATEGORIES,
  ISSUE_CATEGORY_META,
  PARTNER_CATEGORIES,
  PARTNER_CATEGORY_META,
  STATION_AVAILABILITY,
  STATION_AVAILABILITY_META,
  VENDOR_STATUS_META,
  VENDOR_STATUSES,
} from '@echargex/shared';
import { act, renderHook } from '@testing-library/react-native';

import i18next, { resources } from './index';
import { enumLabels, useEnumLabels } from './enums';

afterEach(async () => {
  await act(async () => {
    await i18next.changeLanguage('en');
  });
});

type Dict = Record<string, unknown>;
const enEnums = resources.en.common.enums as unknown as Dict;
const at = (tree: Dict, path: string): unknown => path.split('.').reduce<unknown>((node, k) => (node as Dict | undefined)?.[k], tree);

/** Every key the helper reads, with the shared English text it must equal. */
const EXPECTED: [string, string][] = [
  ...PARTNER_CATEGORIES.flatMap((id): [string, string][] => [
    [`partnerCategory.${id}.label`, PARTNER_CATEGORY_META[id].label],
    [`partnerCategory.${id}.description`, PARTNER_CATEGORY_META[id].description],
  ]),
  ...CONNECTOR_STATUSES.map((id): [string, string] => [`connectorStatus.${id}`, CONNECTOR_STATUS_META[id].label]),
  ...STATION_AVAILABILITY.map((id): [string, string] => [`stationAvailability.${id}`, STATION_AVAILABILITY_META[id].label]),
  ...AMENITIES.map((id): [string, string] => [`amenity.${id}`, AMENITY_META[id].label]),
  ...ACCESS_TYPES.map((id): [string, string] => [`accessType.${id}`, ACCESS_TYPE_META[id].label]),
  ...VENDOR_STATUSES.map((id): [string, string] => [`vendorStatus.${id}`, VENDOR_STATUS_META[id].label]),
  ...ISSUE_CATEGORIES.map((id): [string, string] => [`issueCategory.${id}`, ISSUE_CATEGORY_META[id].label]),
  ...CONNECTOR_TYPES.map((id): [string, string] => [`connectorDescription.${id}`, CONNECTOR_META[id].description ?? '']),
];

describe('enum labels', () => {
  it.each(EXPECTED)('English common:enums.%s equals the shared label', (path, shared) => {
    // Read the bundle itself, not t(): t() would fall back to the defaultValue and hide a missing key.
    expect(at(enEnums, path)).toBe(shared);
  });

  it('has no English keys beyond the shared enums', () => {
    const count = (node: unknown): number =>
      typeof node === 'string' ? 1 : Object.values(node as Dict).reduce<number>((n, child) => n + count(child), 0);
    expect(count(enEnums)).toBe(EXPECTED.length);
  });

  it('returns the shared English labels in English', () => {
    const labels = enumLabels(i18next.getFixedT('en'));
    expect(labels.vendorStatus('APPROVED')).toBe(VENDOR_STATUS_META.APPROVED.label);
    expect(labels.connectorStatus('OUT_OF_SERVICE')).toBe(CONNECTOR_STATUS_META.OUT_OF_SERVICE.label);
    expect(labels.partnerCategoryDescription('BATTERY_SWAP')).toBe(PARTNER_CATEGORY_META.BATTERY_SWAP.description);
    expect(labels.connectorDescription('CCS2')).toBe(CONNECTOR_META.CCS2.description);
  });

  it('reads from common whatever namespace the given t defaults to', () => {
    const labels = enumLabels(i18next.getFixedT('hi', 'vendor'));
    expect(labels.vendorStatus('APPROVED')).toBe('वेरिफ़ाइड');
    expect(labels.issueCategory('OTHER')).toBe('कुछ और');
  });

  it('translates to Hindi and re-renders on a language change', async () => {
    const { result } = await renderHook(() => useEnumLabels());
    expect(result.current.vendorStatus('APPROVED')).toBe('Verified');

    await act(async () => {
      await i18next.changeLanguage('hi');
    });

    const hi = result.current;
    expect(hi.vendorStatus('APPROVED')).toBe('वेरिफ़ाइड');
    expect(hi.connectorStatus('AVAILABLE')).toBe('उपलब्ध');
    expect(hi.stationAvailability('BUSY')).toBe('व्यस्त');
    expect(hi.partnerCategory('BATTERY_SWAP')).toBe('बैटरी स्वैप');
    expect(hi.partnerCategory('INSURANCE')).toBe('EV इंश्योरेंस');
    expect(hi.amenity('ATM')).toBe('ATM');
    expect(hi.accessType('CUSTOMERS_ONLY')).toBe('सिर्फ़ ग्राहकों के लिए');
  });
});
