import type { IssueReport, Review, Station } from '@echargex/shared';

import { filterIssues, filterReviews } from './inbox/VendorInboxScreen';
import { filterStations } from './stations/VendorStationsScreen';
import { vendorAccess } from './useVendorAccess';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}), Stack: { Screen: () => null } }));
jest.mock('@/api/hooks/vendor', () => ({}));
jest.mock('@/api/hooks', () => ({}));

const station = (id: string, name: string, city: string, isPublished: boolean) =>
  ({ id, name, isPublished, address: { line1: 'Main Rd', city, state: 'KA', postalCode: '560001', country: 'IN' } }) as unknown as Station;
const issue = (id: string, status: IssueReport['status'], createdAt: string) => ({ id, status, createdAt }) as unknown as IssueReport;
const review = (id: string, rating: number, createdAt: string, reply?: string) =>
  ({ id, rating, createdAt, vendorReply: reply ? { message: reply, createdAt } : undefined }) as unknown as Review;

describe('vendor helpers', () => {
  it('derives portal permissions from vendor status (drafting allowed while pending)', () => {
    expect(vendorAccess('APPROVED')).toMatchObject({ canEdit: true, canPublish: true });
    expect(vendorAccess('PENDING')).toMatchObject({ canEdit: true, canPublish: false, isPending: true });
    expect(vendorAccess('REJECTED')).toMatchObject({ canEdit: false, canPublish: false });
    expect(vendorAccess('SUSPENDED')).toMatchObject({ canEdit: false, canPublish: false });
    expect(vendorAccess(undefined)).toMatchObject({ canEdit: false, canPublish: false });
  });

  it('filters and searches stations', () => {
    const list = [station('a', 'Voltaro Whitefield', 'Bengaluru', true), station('b', 'Airport Hub', 'Mumbai', false), station('c', 'Koramangala', 'Bengaluru', false)];
    expect(filterStations(list, '', 'ALL').map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(filterStations(list, 'bengal', 'DRAFT').map((s) => s.id)).toEqual(['c']);
    expect(filterStations(list, '', 'PUBLISHED').map((s) => s.id)).toEqual(['a']);
    expect(filterStations(list, '560001', 'ALL')).toHaveLength(3);
  });

  it('filters issues and reviews', () => {
    const issues = [issue('1', 'RESOLVED', '2026-12-01'), issue('2', 'OPEN', '2026-12-02'), issue('3', 'ACKNOWLEDGED', '2026-12-03')];
    expect(filterIssues(issues, 'ACTIVE').map((i) => i.id).sort()).toEqual(['2', '3']);
    expect(filterIssues(issues, 'RESOLVED').map((i) => i.id)).toEqual(['1']);
    expect(filterIssues(issues, 'ALL')).toHaveLength(3);
    const reviews = [review('a', 5, '2026-12-03', 'Thanks!'), review('b', 2, '2026-12-02'), review('c', 4, '2026-12-01')];
    expect(filterReviews(reviews, 'UNREPLIED').map((r) => r.id)).toEqual(['b', 'c']);
    expect(filterReviews(reviews, 'LOW').map((r) => r.id)).toEqual(['b']);
  });
});
