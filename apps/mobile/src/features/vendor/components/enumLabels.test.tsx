import type { IssueReport } from '@echargex/shared';
import { act, screen } from '@testing-library/react-native';
import React from 'react';

import i18next from '@/i18n';

import { renderWithProviders } from '../testUtils';
import { IssueRow } from './IssueRow';
import { VendorStatusBadge } from './VendorStatusBadge';

const issue: IssueReport = {
  id: 'i1',
  stationId: 's1',
  userId: 'u1',
  category: 'CONNECTOR_BROKEN',
  status: 'OPEN',
  createdAt: new Date().toISOString(),
};

afterEach(async () => {
  await act(async () => {
    await i18next.changeLanguage('en');
  });
});

describe('enum labels in vendor components', () => {
  it('re-render memoised rows and badges in the new language', async () => {
    await renderWithProviders(
      <>
        <VendorStatusBadge status="APPROVED" />
        <IssueRow issue={issue} stationName="Hub" onPress={() => {}} />
      </>,
    );
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.getByText('Connector broken / damaged')).toBeTruthy();

    await act(async () => {
      await i18next.changeLanguage('hi');
    });

    expect(screen.getByText('वेरिफ़ाइड')).toBeTruthy();
    expect(screen.getByText('कनेक्टर ख़राब / टूटा हुआ')).toBeTruthy();
    expect(screen.queryByText('Verified')).toBeNull();
  });
});
