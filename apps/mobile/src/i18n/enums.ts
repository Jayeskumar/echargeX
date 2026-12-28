import {
  ACCESS_TYPE_META,
  AMENITY_META,
  CONNECTOR_META,
  CONNECTOR_STATUS_META,
  ISSUE_CATEGORY_META,
  PARTNER_CATEGORY_META,
  STATION_AVAILABILITY_META,
  VENDOR_STATUS_META,
  type AccessType,
  type Amenity,
  type ConnectorStatus,
  type ConnectorType,
  type IssueCategory,
  type PartnerCategory,
  type StationAvailability,
  type VendorStatus,
} from '@echargex/shared';
import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Translated display labels for the shared domain enums (`common:enums.*`).
 * Icons, tones and other metadata still come from the `*_META` tables in @echargex/shared; only the
 * text is localised here. The shared English label is the `defaultValue`, so a missing key shows English.
 *
 * Connector type names (`CONNECTOR_META[x].label` / `.short`) and power types (AC/DC) are technical
 * names printed on the plug and the charger, so they are deliberately not translated.
 */
export interface EnumLabels {
  partnerCategory: (id: PartnerCategory) => string;
  partnerCategoryDescription: (id: PartnerCategory) => string;
  connectorStatus: (id: ConnectorStatus) => string;
  stationAvailability: (id: StationAvailability) => string;
  amenity: (id: Amenity) => string;
  accessType: (id: AccessType) => string;
  vendorStatus: (id: VendorStatus) => string;
  issueCategory: (id: IssueCategory) => string;
  connectorDescription: (id: ConnectorType) => string;
}

/**
 * Builds the label functions on any `t` (whatever its default namespace: keys are looked up in `common`).
 * For code that already holds a `t`, such as helpers that compose accessibility labels.
 * In components prefer {@link useEnumLabels}.
 */
export function enumLabels(t: TFunction): EnumLabels {
  const tr = (key: string, defaultValue: string): string => t(`enums.${key}`, { ns: 'common', defaultValue });
  return {
    partnerCategory: (id) => tr(`partnerCategory.${id}.label`, PARTNER_CATEGORY_META[id].label),
    partnerCategoryDescription: (id) => tr(`partnerCategory.${id}.description`, PARTNER_CATEGORY_META[id].description),
    connectorStatus: (id) => tr(`connectorStatus.${id}`, CONNECTOR_STATUS_META[id].label),
    stationAvailability: (id) => tr(`stationAvailability.${id}`, STATION_AVAILABILITY_META[id].label),
    amenity: (id) => tr(`amenity.${id}`, AMENITY_META[id].label),
    accessType: (id) => tr(`accessType.${id}`, ACCESS_TYPE_META[id].label),
    vendorStatus: (id) => tr(`vendorStatus.${id}`, VENDOR_STATUS_META[id].label),
    issueCategory: (id) => tr(`issueCategory.${id}`, ISSUE_CATEGORY_META[id].label),
    connectorDescription: (id) => tr(`connectorDescription.${id}`, CONNECTOR_META[id].description ?? ''),
  };
}

/**
 * Translated enum labels for the current UI language. Built on `useTranslation('common')`, so the
 * calling component re-renders when the language changes (call it inside memoised list rows too).
 */
export function useEnumLabels(): EnumLabels {
  const { t } = useTranslation('common');
  return useMemo(() => enumLabels(t), [t]);
}
